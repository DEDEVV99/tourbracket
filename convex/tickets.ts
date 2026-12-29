import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  createNotification,
  getUserFromSession,
  notifyAllStaffAndAdmin,
  requireStaffOrAdmin,
  requireUser,
} from "./lib/authz";
import { generateRandomCode } from "./lib/crypto";
import { sanitizeImageUrl } from "./lib/imageUrl";

const ALLOWED_DAYS = new Set([0, 1, 3, 7, 30, 60]);

export const createTicket = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    category: v.union(v.literal("reset_password"), v.literal("support")),
    subject: v.string(),
    message: v.string(),
    guestName: v.optional(v.string()),
    guestIdentifier: v.optional(v.string()),
    guestPhone: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getUserFromSession(ctx, args.sessionToken);
    if (!user && args.category !== "reset_password") {
      throw new Error("Silakan login untuk membuka ticket bantuan.");
    }

    let matchedUserId = user?._id;
    if (!matchedUserId && args.guestIdentifier) {
      const id = args.guestIdentifier.trim().toLowerCase();
      const foundByUsername = await ctx.db
        .query("users")
        .withIndex("by_username", (q) => q.eq("username", id))
        .unique();
      const foundByEmail =
        foundByUsername ??
        (await ctx.db
          .query("users")
          .withIndex("by_email", (q) => q.eq("email", id))
          .unique());
      if (foundByEmail) {
        matchedUserId = foundByEmail._id;
      }
    }

    let ticketCode = generateRandomCode("TKT", [4, 4]);
    while (
      await ctx.db
        .query("tickets")
        .withIndex("by_ticketCode", (q) => q.eq("ticketCode", ticketCode))
        .unique()
    ) {
      ticketCode = generateRandomCode("TKT", [4, 4]);
    }

    const now = Date.now();
    const ticketId = await ctx.db.insert("tickets", {
      ticketCode,
      userId: matchedUserId,
      guestName: user ? undefined : args.guestName?.trim() || "Tamu",
      guestIdentifier: args.guestIdentifier?.trim().toLowerCase(),
      guestPhone: args.guestPhone?.replace(/[^0-9]/g, ""),
      category: args.category,
      subject: args.subject.trim().slice(0, 100),
      disappearingDays: 0,
      status: "open",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("ticketMessages", {
      ticketId,
      senderId: user?._id,
      senderName: user?.displayName ?? (args.guestName?.trim() || "Tamu"),
      senderRole: user?.role ?? "user",
      body: args.message.trim().slice(0, 1000),
      messageType: "text",
      createdAt: now,
    });

    await notifyAllStaffAndAdmin(ctx, {
      type: "ticket_new",
      title: `Ticket Baru (${ticketCode})`,
      message: `${args.category === "reset_password" ? "[Reset Sandi] " : ""}${args.subject.trim().slice(0, 100)}`,
      linkUrl: `/tickets/${ticketCode}`,
    });

    return { ticketId, ticketCode };
  },
});

export const setTicketDisappearingDays = mutation({
  args: {
    ticketCode: v.string(),
    sessionToken: v.optional(v.string()),
    days: v.number(),
  },
  handler: async (ctx, args) => {
    if (!ALLOWED_DAYS.has(args.days)) {
      throw new Error("Pilihan pesan sementara hanya 0, 1, 3, 7, 30, atau 60 hari.");
    }
    const ticket = await ctx.db
      .query("tickets")
      .withIndex("by_ticketCode", (q) =>
        q.eq("ticketCode", args.ticketCode.toUpperCase())
      )
      .unique();
    if (!ticket) throw new Error("Ticket tidak ditemukan.");

    const viewer = await getUserFromSession(ctx, args.sessionToken);
    const isStaff = viewer?.role === "admin" || viewer?.role === "staff";
    const isOwner = Boolean(viewer && ticket.userId && viewer._id === ticket.userId);
    if (!isStaff && !isOwner) {
      throw new Error("Anda tidak memiliki izin mengubah pengaturan ticket ini.");
    }

    await ctx.db.patch(ticket._id, { disappearingDays: args.days });
    return { days: args.days };
  },
});

export const listMyTickets = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    if (user.role === "admin" || user.role === "staff") {
      const all = await ctx.db.query("tickets").order("desc").take(150);
      return await Promise.all(
        all.map(async (t) => {
          const owner = t.userId ? await ctx.db.get(t.userId) : null;
          return {
            ...t,
            ownerUsername: owner?.username ?? t.guestIdentifier ?? "tamu",
          };
        })
      );
    }

    const mine = await ctx.db
      .query("tickets")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();
    return mine.map((t) => ({ ...t, ownerUsername: user.username }));
  },
});

export const getTicketRoom = query({
  args: {
    ticketCode: v.string(),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ticket = await ctx.db
      .query("tickets")
      .withIndex("by_ticketCode", (q) =>
        q.eq("ticketCode", args.ticketCode.toUpperCase())
      )
      .unique();
    if (!ticket) return null;

    const viewer = await getUserFromSession(ctx, args.sessionToken);
    const isStaff = viewer?.role === "admin" || viewer?.role === "staff";
    const isOwner = Boolean(viewer && ticket.userId && viewer._id === ticket.userId);
    const isGuestReset = ticket.category === "reset_password" && !args.sessionToken;

    if (!isStaff && !isOwner && !isGuestReset) {
      throw new Error("Anda tidak memiliki akses ke room ticket ini.");
    }

    const now = Date.now();
    const messages = await ctx.db
      .query("ticketMessages")
      .withIndex("by_ticket", (q) => q.eq("ticketId", ticket._id))
      .collect();

    const order = ticket.relatedOrderId
      ? await ctx.db.get(ticket.relatedOrderId)
      : null;

    const owner = ticket.userId ? await ctx.db.get(ticket.userId) : null;

    return {
      ticket,
      owner: owner
        ? {
            _id: owner._id,
            username: owner.username,
            displayName: owner.displayName,
            role: owner.role,
            phoneNumber: isStaff ? owner.phoneNumber ?? "" : undefined,
          }
        : null,
      order,
      messages: messages
        .filter((m) => !m.expiresAt || m.expiresAt > now)
        .sort((a, b) => a.createdAt - b.createdAt),
      canManage: Boolean(isStaff),
      isAdmin: viewer?.role === "admin",
    };
  },
});

export const sendMessage = mutation({
  args: {
    ticketCode: v.string(),
    sessionToken: v.optional(v.string()),
    body: v.string(),
    attachmentUrl: v.optional(v.string()),
    attachmentStorageId: v.optional(v.id("_storage")),
    isPaymentProof: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const ticket = await ctx.db
      .query("tickets")
      .withIndex("by_ticketCode", (q) =>
        q.eq("ticketCode", args.ticketCode.toUpperCase())
      )
      .unique();
    if (!ticket) throw new Error("Ticket tidak ditemukan.");

    const text = args.body.trim().slice(0, 1000);
    let resolvedUrl = sanitizeImageUrl(args.attachmentUrl);
    if (args.attachmentStorageId) {
      const storageUrl = await ctx.storage.getUrl(args.attachmentStorageId);
      if (storageUrl) resolvedUrl = storageUrl;
    }

    if (!text && !resolvedUrl) {
      throw new Error("Pesan atau lampiran tidak boleh kosong.");
    }

    const viewer = await getUserFromSession(ctx, args.sessionToken);
    const isStaff = viewer?.role === "admin" || viewer?.role === "staff";
    const isOwner = Boolean(viewer && ticket.userId && viewer._id === ticket.userId);
    const isGuestReset = ticket.category === "reset_password" && !viewer;

    if (!isStaff && !isOwner && !isGuestReset) {
      throw new Error("Anda tidak memiliki izin mengirim pesan di ticket ini.");
    }

    const now = Date.now();
    const days = ticket.disappearingDays ?? 0;
    const expiresAt =
      days > 0 ? now + days * 24 * 60 * 60 * 1000 : undefined;

    await ctx.db.insert("ticketMessages", {
      ticketId: ticket._id,
      senderId: viewer?._id,
      senderName: viewer?.displayName ?? ticket.guestName ?? "Tamu",
      senderRole: viewer?.role ?? "user",
      body: text || "Mengirim bukti pembayaran.",
      messageType: args.isPaymentProof && resolvedUrl ? "payment_proof" : "text",
      attachmentUrl: resolvedUrl,
      attachmentStorageId: args.attachmentStorageId,
      expiresAt,
      createdAt: now,
    });

    if (args.isPaymentProof && resolvedUrl && ticket.relatedOrderId) {
      await ctx.db.patch(ticket.relatedOrderId, {
        proofUrl: resolvedUrl,
        proofStorageId: args.attachmentStorageId,
        updatedAt: now,
      });
    }

    await ctx.db.patch(ticket._id, {
      status:
        isStaff && ticket.status === "open" ? "in_progress" : ticket.status,
      assignedStaffId:
        isStaff && !ticket.assignedStaffId ? viewer._id : ticket.assignedStaffId,
      updatedAt: now,
    });

    if (isStaff && ticket.userId && ticket.userId !== viewer?._id) {
      await createNotification(ctx, {
        userId: ticket.userId,
        type: "ticket_reply",
        title: `Balasan Ticket #${ticket.ticketCode}`,
        message: `${viewer?.displayName ?? "Staff"}: ${(text || "Mengirim lampiran").slice(0, 100)}`,
        linkUrl: `/tickets/${ticket.ticketCode}`,
      });
    } else if (!isStaff) {
      await notifyAllStaffAndAdmin(ctx, {
        type: "ticket_reply",
        title: args.isPaymentProof
          ? `Bukti Bayar #${ticket.ticketCode}`
          : `Pesan Baru #${ticket.ticketCode}`,
        message: (text || "Lampiran bukti pembayaran dikirim.").slice(0, 100),
        linkUrl: `/tickets/${ticket.ticketCode}`,
      });
    }
  },
});

export const updateTicketStatus = mutation({
  args: {
    sessionToken: v.string(),
    ticketId: v.id("tickets"),
    status: v.union(
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("resolved"),
      v.literal("closed")
    ),
  },
  handler: async (ctx, args) => {
    const staff = await requireStaffOrAdmin(ctx, args.sessionToken);
    const now = Date.now();
    await ctx.db.patch(args.ticketId, {
      status: args.status,
      assignedStaffId: staff._id,
      updatedAt: now,
    });

    await ctx.db.insert("ticketMessages", {
      ticketId: args.ticketId,
      senderId: staff._id,
      senderName: staff.displayName,
      senderRole: "system",
      body: `Status ticket diubah menjadi "${args.status.toUpperCase()}" oleh ${staff.displayName}.`,
      messageType: "system",
      createdAt: now,
    });
  },
});
