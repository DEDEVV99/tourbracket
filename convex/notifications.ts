import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getUserFromSession, requireUser } from "./lib/authz";

export const getSummary = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await getUserFromSession(ctx, args.sessionToken);
    if (!user) {
      return {
        unreadNotifications: 0,
        unreadMessages: 0,
        pendingOrders: 0,
        openTickets: 0,
        recent: [],
      };
    }

    const unreadNotifs = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) =>
        q.eq("userId", user._id).eq("isRead", false)
      )
      .order("desc")
      .take(50);

    // Hitung DM belum dibaca
    const convA = await ctx.db
      .query("conversations")
      .withIndex("by_participantA", (q) => q.eq("participantA", user._id))
      .collect();
    const convB = await ctx.db
      .query("conversations")
      .withIndex("by_participantB", (q) => q.eq("participantB", user._id))
      .collect();
    let unreadMessages = 0;
    for (const c of [...convA, ...convB]) {
      const msgs = await ctx.db
        .query("directMessages")
        .withIndex("by_conversation", (q) => q.eq("conversationId", c._id))
        .collect();
      unreadMessages += msgs.filter(
        (m) => m.senderId !== user._id && !m.isRead
      ).length;
    }

    let pendingOrders = 0;
    let openTickets = 0;
    if (user.role === "admin" || user.role === "staff") {
      const pending = await ctx.db
        .query("tokenOrders")
        .withIndex("by_status", (q) => q.eq("status", "pending"))
        .collect();
      pendingOrders = pending.length;

      const open = await ctx.db
        .query("tickets")
        .withIndex("by_status", (q) => q.eq("status", "open"))
        .collect();
      const inProg = await ctx.db
        .query("tickets")
        .withIndex("by_status", (q) => q.eq("status", "in_progress"))
        .collect();
      openTickets = open.length + inProg.length;
    } else {
      const myTickets = await ctx.db
        .query("tickets")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .collect();
      openTickets = myTickets.filter(
        (t) => t.status === "open" || t.status === "in_progress"
      ).length;
    }

    const recent = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(20);

    return {
      unreadNotifications: unreadNotifs.length,
      unreadMessages,
      pendingOrders,
      openTickets,
      recent,
    };
  },
});

export const markRead = mutation({
  args: {
    sessionToken: v.string(),
    notificationId: v.id("notifications"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const notif = await ctx.db.get(args.notificationId);
    if (!notif || notif.userId !== user._id) return;
    await ctx.db.patch(notif._id, { isRead: true });
  },
});

export const markAllRead = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) =>
        q.eq("userId", user._id).eq("isRead", false)
      )
      .collect();
    for (const n of unread) {
      await ctx.db.patch(n._id, { isRead: true });
    }
  },
});
