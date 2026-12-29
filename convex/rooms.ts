import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import {
  canEditRoom,
  createNotification,
  getUserFromSession,
  requireRoomOwner,
  requireUser,
} from "./lib/authz";
import { sanitizeImageUrl } from "./lib/imageUrl";
import { generateRandomCode } from "./lib/crypto";

export const getPublicStats = query({
  args: {},
  handler: async (ctx) => {
    const rooms = await ctx.db.query("rooms").collect();
    const users = await ctx.db.query("users").collect();
    const liveMatches = await ctx.db.query("matches").collect();
    return {
      totalRooms: rooms.length,
      liveRooms: rooms.filter((r) => r.status === "live").length,
      totalUsers: users.length,
      activeMatches: liveMatches.filter((m) => m.status === "live").length,
    };
  },
});

export const listPublic = query({
  args: {
    status: v.optional(
      v.union(v.literal("all"), v.literal("live"), v.literal("completed"))
    ),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const all = await ctx.db
      .query("rooms")
      .withIndex("by_public_status", (q) => q.eq("isPublic", true))
      .order("desc")
      .take(100);

    const term = (args.search ?? "").trim().replace(/^#/, "").toLowerCase();
    return all.filter((r) => {
      if (args.status && args.status !== "all" && r.status !== args.status) {
        return false;
      }
      if (!term) return true;
      return (
        r.code.toLowerCase().includes(term) ||
        r.title.toLowerCase().includes(term) ||
        r.game.toLowerCase().includes(term)
      );
    });
  },
});

export const checkRoomExists = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    const cleaned = args.code.trim().replace(/^#/, "").toUpperCase();
    if (!cleaned) return { exists: false, code: "" };
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", cleaned))
      .unique();
    return { exists: Boolean(room), code: cleaned, title: room?.title ?? null };
  },
});

export const getByCode = query({
  args: {
    code: v.string(),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const cleaned = args.code.trim().replace(/^#/, "").toUpperCase();
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", cleaned))
      .unique();
    if (!room) return null;

    const viewer = await getUserFromSession(ctx, args.sessionToken);
    const matches = await ctx.db
      .query("matches")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect();

    const owner = await ctx.db.get(room.ownerId);
    const editors = await Promise.all(room.editorIds.map((id) => ctx.db.get(id)));

    return {
      room,
      owner: owner
        ? { _id: owner._id, username: owner.username, displayName: owner.displayName }
        : null,
      editors: editors
        .filter((e): e is NonNullable<typeof e> => e !== null)
        .map((e) => ({ _id: e._id, username: e.username, displayName: e.displayName })),
      matches: matches.sort((a, b) => a.round - b.round || a.position - b.position),
      canEdit: canEditRoom(viewer, room),
      isOwner: Boolean(
        viewer && (viewer.role === "admin" || viewer._id === room.ownerId)
      ),
    };
  },
});

export const createRoom = mutation({
  args: {
    sessionToken: v.string(),
    title: v.string(),
    game: v.string(),
    description: v.optional(v.string()),
    bannerUrl: v.optional(v.string()),
    format: v.union(
      v.literal("single_elimination"),
      v.literal("double_elimination"),
      v.literal("round_robin")
    ),
    bracketSize: v.number(),
    isPublic: v.boolean(),
    participants: v.array(v.string()),
    tokenCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);

    const size = Math.max(4, Math.floor(args.bracketSize));
    const isPowerOfTwo = (size & (size - 1)) === 0;
    if (!isPowerOfTwo || size > 512) {
      throw new Error(
        "Ukuran bracket harus kelipatan pangkat 2 (4, 8, 16, 32, 64, 128, 256, 512)."
      );
    }

    const cleanParticipants = args.participants
      .map((p) => p.trim())
      .filter(Boolean)
      .slice(0, size);

    if (cleanParticipants.length < 2) {
      throw new Error("Minimal 2 peserta untuk membuat bagan turnamen.");
    }

    let consumedTokenId: Id<"tokens"> | undefined = undefined;
    if (size >= 16 && user.role !== "admin") {
      const cleanToken = args.tokenCode?.trim().toUpperCase();
      if (!cleanToken) {
        throw new Error(
          `Bracket ${size} peserta wajib menggunakan 1 Token. Silakan pesan token di menu Token.`
        );
      }

      const tokenDoc = await ctx.db
        .query("tokens")
        .withIndex("by_code", (q) => q.eq("code", cleanToken))
        .unique();

      if (!tokenDoc) {
        throw new Error("Kode token tidak ditemukan.");
      }
      if (tokenDoc.ownerId !== user._id) {
        throw new Error("Token ini bukan milik akun Anda.");
      }
      if (tokenDoc.status !== "active") {
        throw new Error(
          `Token sudah ${tokenDoc.status === "used" ? "digunakan" : "dinonaktifkan"}.`
        );
      }
      consumedTokenId = tokenDoc._id;
    }

    let code = generateRandomCode("", [6]);
    while (
      await ctx.db
        .query("rooms")
        .withIndex("by_code", (q) => q.eq("code", code))
        .unique()
    ) {
      code = generateRandomCode("", [6]);
    }

    const totalRounds = Math.log2(size);
    const now = Date.now();

    const roomId = await ctx.db.insert("rooms", {
      code,
      title: args.title.trim().slice(0, 80) || "Turnamen Baru",
      game: args.game.trim().slice(0, 40) || "Esports",
      description: args.description?.trim().slice(0, 300),
      bannerUrl: sanitizeImageUrl(args.bannerUrl),
      ownerId: user._id,
      editorIds: [],
      format: args.format,
      bracketSize: size,
      status: "live",
      isPublic: args.isPublic,
      maxParticipants: size,
      participants: cleanParticipants,
      tokenId: consumedTokenId,
      createdAt: now,
      updatedAt: now,
    });

    if (consumedTokenId) {
      await ctx.db.patch(consumedTokenId, {
        status: "used",
        usedInRoomId: roomId,
        usedAt: now,
      });
    }

    const slots: string[] = [];
    for (let i = 0; i < size; i++) {
      slots.push(cleanParticipants[i] ?? "BYE");
    }

    const roundMatchIds: Record<number, Id<"matches">[]> = {};
    for (let r = totalRounds; r >= 1; r--) {
      const count = Math.pow(2, totalRounds - r);
      roundMatchIds[r] = [];
      for (let pos = 0; pos < count; pos++) {
        const nextMatchId =
          r < totalRounds ? roundMatchIds[r + 1][Math.floor(pos / 2)] : undefined;
        const nextSlot =
          r < totalRounds ? (pos % 2 === 0 ? "A" : "B") : undefined;

        const playerA = r === 1 ? slots[pos * 2] : undefined;
        const playerB = r === 1 ? slots[pos * 2 + 1] : undefined;

        const matchId = await ctx.db.insert("matches", {
          roomId,
          round: r,
          position: pos,
          bracketSide: r === totalRounds ? "grand_final" : "upper",
          playerA,
          playerB,
          scoreA: 0,
          scoreB: 0,
          status:
            r === 1 && playerA !== "BYE" && playerB !== "BYE" ? "live" : "pending",
          nextMatchId,
          nextSlot,
          updatedAt: now,
        });
        roundMatchIds[r].push(matchId);
      }
    }

    // Auto-advance match babak 1 yang melawan BYE
    const round1Ids = roundMatchIds[1];
    for (const matchId of round1Ids) {
      const match = await ctx.db.get(matchId);
      if (!match) continue;
      if (match.playerA === "BYE" && match.playerB === "BYE") continue;
      if (match.playerA === "BYE" || match.playerB === "BYE") {
        const winner = match.playerA === "BYE" ? match.playerB : match.playerA;
        const eliminatedSlot = match.playerA === "BYE" ? "A" : "B";
        await ctx.db.patch(matchId, {
          winner,
          eliminatedSlot,
          status: "completed",
          updatedAt: now,
        });
        if (match.nextMatchId && match.nextSlot && winner) {
          const nextMatch = await ctx.db.get(match.nextMatchId);
          if (nextMatch) {
            const patch =
              match.nextSlot === "A" ? { playerA: winner } : { playerB: winner };
            const bothReady =
              (match.nextSlot === "A" ? winner : nextMatch.playerA) &&
              (match.nextSlot === "B" ? winner : nextMatch.playerB);
            await ctx.db.patch(nextMatch._id, {
              ...patch,
              status: bothReady ? "live" : nextMatch.status,
              updatedAt: now,
            });
          }
        }
      }
    }

    // Kirim notifikasi ke semua follower yang mengaktifkan saklar notifikasi
    const followers = await ctx.db
      .query("follows")
      .withIndex("by_following", (q) => q.eq("followingId", user._id))
      .collect();
    for (const f of followers) {
      if (f.notifyOnNewRoom) {
        await createNotification(ctx, {
          userId: f.followerId,
          type: "new_room_from_followed",
          title: `Turnamen Baru dari @${user.username}`,
          message: `${args.title.trim() || "Turnamen Baru"} (${args.game} • ${size} Slot)`,
          linkUrl: `/room/${code}`,
        });
      }
    }

    return { roomId, code };
  },
});

export const inviteEditorByUsername = mutation({
  args: {
    sessionToken: v.string(),
    roomId: v.id("rooms"),
    username: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new Error("Room tidak ditemukan.");
    requireRoomOwner(user, room);

    const target = await ctx.db
      .query("users")
      .withIndex("by_username", (q) =>
        q.eq("username", args.username.toLowerCase().trim())
      )
      .unique();
    if (!target) throw new Error("Pengguna tidak ditemukan.");
    if (target._id === room.ownerId) {
      throw new Error("Pemilik room otomatis memiliki akses editor.");
    }

    if (!room.editorIds.includes(target._id)) {
      await ctx.db.patch(room._id, {
        editorIds: [...room.editorIds, target._id],
        updatedAt: Date.now(),
      });
    }
    return { username: target.username };
  },
});

export const removeEditor = mutation({
  args: {
    sessionToken: v.string(),
    roomId: v.id("rooms"),
    editorId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new Error("Room tidak ditemukan.");
    requireRoomOwner(user, room);

    await ctx.db.patch(room._id, {
      editorIds: room.editorIds.filter((id) => id !== args.editorId),
      updatedAt: Date.now(),
    });
  },
});

export const deleteRoom = mutation({
  args: {
    sessionToken: v.string(),
    roomId: v.id("rooms"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const room = await ctx.db.get(args.roomId);
    if (!room) throw new Error("Room tidak ditemukan.");

    const isAllowed =
      user.role === "admin" ||
      user.role === "staff" ||
      room.ownerId === user._id;
    if (!isAllowed) {
      throw new Error("Hanya pemilik room, Staff, atau Admin yang dapat menghapus turnamen ini.");
    }

    const matches = await ctx.db
      .query("matches")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .collect();
    for (const m of matches) {
      await ctx.db.delete(m._id);
    }

    await ctx.db.delete(room._id);

    await ctx.db.insert("auditLogs", {
      actorId: user._id,
      actorUsername: user.username,
      action: "DELETE_ROOM",
      targetType: "rooms",
      targetId: String(room._id),
      detail: `Menghapus turnamen "${room.title}" (#${room.code}) beserta ${matches.length} pertandingan.`,
      createdAt: Date.now(),
    });

    return { success: true, code: room.code };
  },
});

export const listMine = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const owned = await ctx.db
      .query("rooms")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();
    return owned;
  },
});
