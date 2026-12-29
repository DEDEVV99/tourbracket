import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  createNotification,
  getUserFromSession,
  requireUser,
} from "./lib/authz";
import { Id } from "./_generated/dataModel";

const ALLOWED_DAYS = new Set([0, 1, 3, 7, 30, 60]);

function makePairKey(a: Id<"users">, b: Id<"users">): string {
  return [String(a), String(b)].sort().join("::");
}

export const searchUsers = query({
  args: {
    q: v.optional(v.string()),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const viewer = await getUserFromSession(ctx, args.sessionToken);
    const term = (args.q ?? "").trim().toLowerCase();
    const allUsers = await ctx.db.query("users").order("desc").take(100);

    const filtered = allUsers.filter((u) => {
      if (u.isBanned) return false;
      if (!term) return true;
      return (
        u.username.toLowerCase().includes(term) ||
        u.displayName.toLowerCase().includes(term)
      );
    });

    return await Promise.all(
      filtered.slice(0, 40).map(async (u) => {
        const followers = await ctx.db
          .query("follows")
          .withIndex("by_following", (q) => q.eq("followingId", u._id))
          .collect();

        let followDoc = null;
        if (viewer && viewer._id !== u._id) {
          followDoc = await ctx.db
            .query("follows")
            .withIndex("by_pair", (q) =>
              q.eq("followerId", viewer._id).eq("followingId", u._id)
            )
            .unique();
        }

        const now = Date.now();
        return {
          _id: u._id,
          username: u.username,
          displayName: u.displayName,
          avatarUrl: u.avatarUrl,
          bio: u.bio,
          role: u.role,
          followerCount: followers.length,
          isFollowing: Boolean(followDoc),
          notifyOnNewRoom: followDoc ? followDoc.notifyOnNewRoom : false,
          isSelf: viewer?._id === u._id,
          isOnline: Boolean(u.lastSeenAt && now - u.lastSeenAt < 5 * 60 * 1000),
          lastSeenAt: u.lastSeenAt ?? u.updatedAt,
        };
      })
    );
  },
});

export const toggleFollow = mutation({
  args: {
    sessionToken: v.string(),
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    if (viewer._id === args.targetUserId) {
      throw new Error("Tidak bisa mengikuti akun sendiri.");
    }
    const target = await ctx.db.get(args.targetUserId);
    if (!target) throw new Error("Pengguna tidak ditemukan.");

    const existing = await ctx.db
      .query("follows")
      .withIndex("by_pair", (q) =>
        q.eq("followerId", viewer._id).eq("followingId", target._id)
      )
      .unique();

    if (existing) {
      await ctx.db.delete(existing._id);
      return { isFollowing: false, notifyOnNewRoom: false };
    }

    await ctx.db.insert("follows", {
      followerId: viewer._id,
      followingId: target._id,
      notifyOnNewRoom: true,
      createdAt: Date.now(),
    });

    await createNotification(ctx, {
      userId: target._id,
      type: "new_follower",
      title: "Pengikut Baru",
      message: `@${viewer.username} mulai mengikuti Anda.`,
      linkUrl: `/profile/${viewer.username}`,
    });

    return { isFollowing: true, notifyOnNewRoom: true };
  },
});

export const toggleRoomNotification = mutation({
  args: {
    sessionToken: v.string(),
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    const existing = await ctx.db
      .query("follows")
      .withIndex("by_pair", (q) =>
        q.eq("followerId", viewer._id).eq("followingId", args.targetUserId)
      )
      .unique();

    if (!existing) {
      throw new Error("Follow pengguna ini terlebih dahulu untuk mengatur notifikasi.");
    }

    const nextVal = !existing.notifyOnNewRoom;
    await ctx.db.patch(existing._id, { notifyOnNewRoom: nextVal });
    return { notifyOnNewRoom: nextVal };
  },
});

export const getOrCreateConversation = mutation({
  args: {
    sessionToken: v.string(),
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    if (viewer._id === args.targetUserId) {
      throw new Error("Tidak bisa mengirim pesan ke diri sendiri.");
    }
    const target = await ctx.db.get(args.targetUserId);
    if (!target) throw new Error("Pengguna tidak ditemukan.");

    const pairKey = makePairKey(viewer._id, target._id);
    const existing = await ctx.db
      .query("conversations")
      .withIndex("by_pairKey", (q) => q.eq("pairKey", pairKey))
      .unique();

    if (existing) {
      return { conversationId: existing._id };
    }

    const now = Date.now();
    const id = await ctx.db.insert("conversations", {
      participantA: viewer._id,
      participantB: target._id,
      pairKey,
      disappearingDays: 0,
      lastMessage: "",
      lastMessageAt: now,
      createdAt: now,
    });
    return { conversationId: id };
  },
});

export const setDisappearingDays = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
    days: v.number(),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    const conv = await ctx.db.get(args.conversationId);
    if (!conv) throw new Error("Percakapan tidak ditemukan.");
    if (conv.participantA !== viewer._id && conv.participantB !== viewer._id) {
      throw new Error("Akses percakapan ditolak.");
    }
    if (!ALLOWED_DAYS.has(args.days)) {
      throw new Error("Pilihan pesan sementara hanya 0 (mati), 1, 3, 7, 30, atau 60 hari.");
    }
    await ctx.db.patch(conv._id, { disappearingDays: args.days });
    return { days: args.days };
  },
});

export const listConversations = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    const convA = await ctx.db
      .query("conversations")
      .withIndex("by_participantA", (q) => q.eq("participantA", viewer._id))
      .collect();
    const convB = await ctx.db
      .query("conversations")
      .withIndex("by_participantB", (q) => q.eq("participantB", viewer._id))
      .collect();

    const merged = [...convA, ...convB].sort(
      (a, b) => b.lastMessageAt - a.lastMessageAt
    );

    const now = Date.now();
    return await Promise.all(
      merged.map(async (c) => {
        const peerId =
          c.participantA === viewer._id ? c.participantB : c.participantA;
        const peer = await ctx.db.get(peerId);
        const msgs = await ctx.db
          .query("directMessages")
          .withIndex("by_conversation", (q) => q.eq("conversationId", c._id))
          .collect();
        const unreadCount = msgs.filter(
          (m) =>
            m.senderId !== viewer._id &&
            !m.isRead &&
            (!m.expiresAt || m.expiresAt > now)
        ).length;

        return {
          _id: c._id,
          disappearingDays: c.disappearingDays ?? 0,
          lastMessage: c.lastMessage,
          lastMessageAt: c.lastMessageAt,
          unreadCount,
          peer: peer
            ? {
                _id: peer._id,
                username: peer.username,
                displayName: peer.displayName,
                avatarUrl: peer.avatarUrl,
                role: peer.role,
                isOnline: Boolean(
                  peer.lastSeenAt && now - peer.lastSeenAt < 5 * 60 * 1000
                ),
                lastSeenAt: peer.lastSeenAt ?? peer.updatedAt,
              }
            : null,
        };
      })
    );
  },
});

export const getMessages = query({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    const conv = await ctx.db.get(args.conversationId);
    if (!conv) return [];
    if (conv.participantA !== viewer._id && conv.participantB !== viewer._id) {
      throw new Error("Akses percakapan ditolak.");
    }
    const now = Date.now();
    const msgs = await ctx.db
      .query("directMessages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", args.conversationId)
      )
      .collect();
    return msgs
      .filter((m) => !m.expiresAt || m.expiresAt > now)
      .sort((a, b) => a.createdAt - b.createdAt);
  },
});

export const sendDirectMessage = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    const conv = await ctx.db.get(args.conversationId);
    if (!conv) throw new Error("Percakapan tidak ditemukan.");
    if (conv.participantA !== viewer._id && conv.participantB !== viewer._id) {
      throw new Error("Akses percakapan ditolak.");
    }
    const text = args.body.trim().slice(0, 1000);
    if (!text) throw new Error("Pesan tidak boleh kosong.");

    const now = Date.now();
    const days = conv.disappearingDays ?? 0;
    const expiresAt =
      days > 0 ? now + days * 24 * 60 * 60 * 1000 : undefined;

    await ctx.db.insert("directMessages", {
      conversationId: conv._id,
      senderId: viewer._id,
      body: text,
      isRead: false,
      expiresAt,
      createdAt: now,
    });

    await ctx.db.patch(conv._id, {
      lastMessage: text.slice(0, 120),
      lastMessageAt: now,
    });

    const peerId =
      conv.participantA === viewer._id ? conv.participantB : conv.participantA;
    await createNotification(ctx, {
      userId: peerId,
      type: "direct_message",
      title: `Pesan baru dari @${viewer.username}`,
      message: text.slice(0, 120),
      linkUrl: `/messages?c=${conv._id}`,
    });
  },
});

export const markConversationRead = mutation({
  args: {
    sessionToken: v.string(),
    conversationId: v.id("conversations"),
  },
  handler: async (ctx, args) => {
    const viewer = await requireUser(ctx, args.sessionToken);
    const msgs = await ctx.db
      .query("directMessages")
      .withIndex("by_conversation", (q) =>
        q.eq("conversationId", args.conversationId)
      )
      .collect();
    for (const m of msgs) {
      if (m.senderId !== viewer._id && !m.isRead) {
        await ctx.db.patch(m._id, { isRead: true });
      }
    }
  },
});
