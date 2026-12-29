import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireRoomEditor, requireUser } from "./lib/authz";

export const eliminatePlayer = mutation({
  args: {
    sessionToken: v.string(),
    matchId: v.id("matches"),
    eliminatedSlot: v.union(v.literal("A"), v.literal("B")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const match = await ctx.db.get(args.matchId);
    if (!match) throw new Error("Pertandingan tidak ditemukan.");

    const room = await ctx.db.get(match.roomId);
    if (!room) throw new Error("Room tidak ditemukan.");

    requireRoomEditor(user, room);

    if (match.status === "completed") {
      throw new Error("Pertandingan ini sudah selesai. Gunakan Undo jika ingin mengubah.");
    }
    if (!match.playerA || !match.playerB) {
      throw new Error("Kedua peserta harus terisi sebelum mencoret tim.");
    }

    const winner = args.eliminatedSlot === "A" ? match.playerB : match.playerA;
    const loser = args.eliminatedSlot === "A" ? match.playerA : match.playerB;
    const now = Date.now();

    await ctx.db.patch(match._id, {
      eliminatedSlot: args.eliminatedSlot,
      winner,
      status: "completed",
      updatedBy: user._id,
      updatedAt: now,
    });

    if (match.nextMatchId && match.nextSlot) {
      const nextMatch = await ctx.db.get(match.nextMatchId);
      if (nextMatch) {
        const patch =
          match.nextSlot === "A" ? { playerA: winner } : { playerB: winner };
        const hasBoth =
          (match.nextSlot === "A" ? winner : nextMatch.playerA) &&
          (match.nextSlot === "B" ? winner : nextMatch.playerB);

        await ctx.db.patch(nextMatch._id, {
          ...patch,
          status: hasBoth ? "live" : nextMatch.status,
          updatedAt: now,
        });
      }
    } else {
      await ctx.db.patch(room._id, {
        status: "completed",
        champion: winner,
        runnerUp: loser,
        updatedAt: now,
      });
    }

    return { winner, loser };
  },
});

export const undoElimination = mutation({
  args: {
    sessionToken: v.string(),
    matchId: v.id("matches"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const match = await ctx.db.get(args.matchId);
    if (!match) throw new Error("Pertandingan tidak ditemukan.");
    const room = await ctx.db.get(match.roomId);
    if (!room) throw new Error("Room tidak ditemukan.");
    requireRoomEditor(user, room);

    if (match.status !== "completed") {
      throw new Error("Match ini belum selesai.");
    }

    const now = Date.now();
    if (match.nextMatchId && match.nextSlot) {
      const nextMatch = await ctx.db.get(match.nextMatchId);
      if (nextMatch && nextMatch.status === "completed") {
        throw new Error(
          "Tidak bisa membatalkan karena pertandingan di babak berikutnya sudah selesai."
        );
      }
      if (nextMatch) {
        const patch =
          match.nextSlot === "A" ? { playerA: undefined } : { playerB: undefined };
        await ctx.db.patch(nextMatch._id, {
          ...patch,
          status: "pending",
          updatedAt: now,
        });
      }
    } else {
      await ctx.db.patch(room._id, {
        status: "live",
        champion: undefined,
        runnerUp: undefined,
        updatedAt: now,
      });
    }

    await ctx.db.patch(match._id, {
      eliminatedSlot: undefined,
      winner: undefined,
      status: "live",
      updatedBy: user._id,
      updatedAt: now,
    });
    return { success: true };
  },
});
