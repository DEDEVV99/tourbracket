import { internalMutation } from "./_generated/server";

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export const purgeExpiredMessages = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    const expiredDMs = await ctx.db
      .query("directMessages")
      .withIndex("by_expiresAt", (q) => q.lte("expiresAt", now))
      .take(200);

    for (const msg of expiredDMs) {
      if (msg.expiresAt && msg.expiresAt <= now) {
        await ctx.db.delete(msg._id);
      }
    }

    const expiredTickets = await ctx.db
      .query("ticketMessages")
      .withIndex("by_expiresAt", (q) => q.lte("expiresAt", now))
      .take(200);

    for (const msg of expiredTickets) {
      if (msg.expiresAt && msg.expiresAt <= now) {
        if (msg.attachmentStorageId) {
          await ctx.storage.delete(msg.attachmentStorageId).catch(() => {});
        }
        await ctx.db.delete(msg._id);
      }
    }
  },
});

export const purgeCompletedQueues = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - THREE_DAYS_MS;

    // 1. Antrean pembelian token yang sudah selesai (approved / rejected) > 3 hari
    for (const status of ["approved", "rejected"] as const) {
      const orders = await ctx.db
        .query("tokenOrders")
        .withIndex("by_status", (q) => q.eq("status", status))
        .take(100);
      for (const order of orders) {
        const finishedAt = order.updatedAt ?? order.createdAt;
        if (finishedAt <= cutoff) {
          await ctx.db.delete(order._id);
        }
      }
    }

    // 2. Antrean ticket yang sudah selesai (closed) > 3 hari
    const closedTickets = await ctx.db
      .query("tickets")
      .withIndex("by_status", (q) => q.eq("status", "closed"))
      .take(100);
    for (const ticket of closedTickets) {
      const finishedAt = ticket.updatedAt ?? ticket.createdAt;
      if (finishedAt <= cutoff) {
        const msgs = await ctx.db
          .query("ticketMessages")
          .withIndex("by_ticket", (q) => q.eq("ticketId", ticket._id))
          .collect();
        for (const msg of msgs) {
          if (msg.attachmentStorageId) {
            await ctx.storage.delete(msg.attachmentStorageId).catch(() => {});
          }
          await ctx.db.delete(msg._id);
        }
        await ctx.db.delete(ticket._id);
      }
    }

    // 3. Antrean donasi yang ditolak > 3 hari (verified disimpan untuk leaderboard kuartalan)
    const rejectedDonations = await ctx.db
      .query("donations")
      .withIndex("by_status", (q) => q.eq("status", "rejected"))
      .take(100);
    for (const d of rejectedDonations) {
      const finishedAt = d.verifiedAt ?? d.createdAt;
      if (finishedAt <= cutoff) {
        await ctx.db.delete(d._id);
      }
    }
  },
});
