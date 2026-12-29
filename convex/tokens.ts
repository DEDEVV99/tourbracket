import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  createNotification,
  notifyAllStaffAndAdmin,
  requireAdmin,
  requireStaffOrAdmin,
  requireUser,
  writeAuditLog,
} from "./lib/authz";
import { generateRandomCode } from "./lib/crypto";
import { sanitizeImageUrl } from "./lib/imageUrl";

export const BASE_TOKEN_PRICE = 12000;
export const PACKAGE_DISCOUNT_RATE = 0.05;
export const PACKAGE_PRESETS = [1, 3, 5, 10, 25, 50, 80, 100];

export function calculateTokenOrderPrice(
  quantity: number,
  orderType: "manual" | "package"
) {
  const qty = Math.max(1, Math.floor(quantity));
  if (qty > 500) {
    throw new Error("Maksimal 500 token per transaksi.");
  }
  const subtotal = qty * BASE_TOKEN_PRICE;
  const discountRate =
    orderType === "package" && PACKAGE_PRESETS.includes(qty)
      ? PACKAGE_DISCOUNT_RATE
      : 0;
  const discountAmount = Math.round(subtotal * discountRate);
  const finalTotal = subtotal - discountAmount;

  return { qty, subtotal, discountRate, discountAmount, finalTotal };
}

function computePromoDiscount(
  baseTotalAfterPkg: number,
  promo: {
    discountType: "percent" | "fixed";
    discountValue: number;
  }
) {
  if (baseTotalAfterPkg <= 0) return 0;
  if (promo.discountType === "percent") {
    const pct = Math.min(100, Math.max(1, promo.discountValue));
    return Math.min(baseTotalAfterPkg, Math.round((baseTotalAfterPkg * pct) / 100));
  }
  return Math.min(baseTotalAfterPkg, Math.max(0, Math.floor(promo.discountValue)));
}

export const getPricingConfig = query({
  args: {},
  handler: async () => {
    return {
      unitPrice: BASE_TOKEN_PRICE,
      discountRate: PACKAGE_DISCOUNT_RATE,
      packages: PACKAGE_PRESETS.map((qty) => ({
        ...calculateTokenOrderPrice(qty, "package"),
      })),
    };
  },
});

export const validatePromoCode = query({
  args: {
    code: v.string(),
    quantity: v.number(),
    orderType: v.union(v.literal("manual"), v.literal("package")),
  },
  handler: async (ctx, args) => {
    const cleanCode = args.code.trim().toUpperCase();
    if (!cleanCode) {
      return { valid: false, message: "Masukkan kode promo terlebih dahulu." };
    }
    const promo = await ctx.db
      .query("promoCodes")
      .withIndex("by_code", (q) => q.eq("code", cleanCode))
      .unique();
    if (!promo || !promo.isActive) {
      return { valid: false, message: "Kode promo tidak ditemukan atau tidak aktif." };
    }
    if (promo.expiresAt && promo.expiresAt < Date.now()) {
      return { valid: false, message: "Kode promo sudah kedaluwarsa." };
    }
    if (promo.maxUses !== undefined && promo.usedCount >= promo.maxUses) {
      return { valid: false, message: "Kuota kode promo sudah habis." };
    }
    const calc = calculateTokenOrderPrice(args.quantity, args.orderType);
    if (promo.minQty && calc.qty < promo.minQty) {
      return {
        valid: false,
        message: `Minimal pembelian ${promo.minQty} token untuk memakai kode ini.`,
      };
    }
    const promoDiscount = computePromoDiscount(calc.finalTotal, promo);
    return {
      valid: true,
      code: promo.code,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
      promoDiscount,
      finalTotal: Math.max(0, calc.finalTotal - promoDiscount),
      message:
        promo.discountType === "percent"
          ? `Diskon ${promo.discountValue}% berhasil diterapkan!`
          : `Potongan Rp ${promo.discountValue.toLocaleString("id-ID")} berhasil diterapkan!`,
    };
  },
});

export const listPromoCodesForAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    return await ctx.db.query("promoCodes").order("desc").collect();
  },
});

export const createPromoCode = mutation({
  args: {
    sessionToken: v.string(),
    code: v.string(),
    discountType: v.union(v.literal("percent"), v.literal("fixed")),
    discountValue: v.number(),
    minQty: v.optional(v.number()),
    maxUses: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const cleanCode = args.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    if (cleanCode.length < 3) {
      throw new Error("Kode promo minimal 3 karakter (huruf/angka).");
    }
    if (args.discountValue <= 0) {
      throw new Error("Nilai diskon harus lebih dari 0.");
    }
    if (args.discountType === "percent" && args.discountValue > 90) {
      throw new Error("Diskon persen maksimal 90%.");
    }
    const existing = await ctx.db
      .query("promoCodes")
      .withIndex("by_code", (q) => q.eq("code", cleanCode))
      .unique();
    if (existing) {
      throw new Error(`Kode promo ${cleanCode} sudah ada.`);
    }

    const id = await ctx.db.insert("promoCodes", {
      code: cleanCode,
      discountType: args.discountType,
      discountValue: Math.floor(args.discountValue),
      minQty: args.minQty && args.minQty > 0 ? Math.floor(args.minQty) : undefined,
      maxUses: args.maxUses && args.maxUses > 0 ? Math.floor(args.maxUses) : undefined,
      usedCount: 0,
      expiresAt: args.expiresAt,
      isActive: true,
      createdBy: admin._id,
      createdAt: Date.now(),
    });

    await writeAuditLog(
      ctx,
      admin,
      "CREATE_PROMO_CODE",
      "promoCodes",
      String(id),
      `Membuat kode promo ${cleanCode} (${args.discountType === "percent" ? `${args.discountValue}%` : `Rp ${args.discountValue.toLocaleString("id-ID")}`})`
    );
    return { id, code: cleanCode };
  },
});

export const togglePromoCode = mutation({
  args: {
    sessionToken: v.string(),
    promoId: v.id("promoCodes"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const promo = await ctx.db.get(args.promoId);
    if (!promo) throw new Error("Kode promo tidak ditemukan.");
    const nextState = !promo.isActive;
    await ctx.db.patch(promo._id, { isActive: nextState });
    await writeAuditLog(
      ctx,
      admin,
      "TOGGLE_PROMO_CODE",
      "promoCodes",
      String(promo._id),
      `${nextState ? "Mengaktifkan" : "Menonaktifkan"} kode promo ${promo.code}`
    );
    return { isActive: nextState };
  },
});

export const deletePromoCode = mutation({
  args: {
    sessionToken: v.string(),
    promoId: v.id("promoCodes"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const promo = await ctx.db.get(args.promoId);
    if (!promo) throw new Error("Kode promo tidak ditemukan.");
    await ctx.db.delete(promo._id);
    await writeAuditLog(
      ctx,
      admin,
      "DELETE_PROMO_CODE",
      "promoCodes",
      String(promo._id),
      `Menghapus kode promo ${promo.code}`
    );
  },
});

export const getMyWallet = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const myTokens = await ctx.db
      .query("tokens")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .collect();

    const myOrders = await ctx.db
      .query("tokenOrders")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .collect();

    return {
      tokens: myTokens,
      orders: myOrders,
      activeCount: myTokens.filter((t) => t.status === "active").length,
    };
  },
});

export const createOrder = mutation({
  args: {
    sessionToken: v.string(),
    orderType: v.union(v.literal("manual"), v.literal("package")),
    quantity: v.number(),
    note: v.optional(v.string()),
    promoCode: v.optional(v.string()),
    proofUrl: v.optional(v.string()),
    proofStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const calc = calculateTokenOrderPrice(args.quantity, args.orderType);
    const now = Date.now();

    let appliedPromoCode: string | undefined = undefined;
    let promoDiscount = 0;

    if (args.promoCode && args.promoCode.trim()) {
      const cleanCode = args.promoCode.trim().toUpperCase();
      const promo = await ctx.db
        .query("promoCodes")
        .withIndex("by_code", (q) => q.eq("code", cleanCode))
        .unique();
      if (!promo || !promo.isActive) {
        throw new Error("Kode promo tidak ditemukan atau sudah tidak aktif.");
      }
      if (promo.expiresAt && promo.expiresAt < now) {
        throw new Error("Kode promo sudah kedaluwarsa.");
      }
      if (promo.maxUses !== undefined && promo.usedCount >= promo.maxUses) {
        throw new Error("Kuota penggunaan kode promo sudah habis.");
      }
      if (promo.minQty && calc.qty < promo.minQty) {
        throw new Error(`Minimal pembelian ${promo.minQty} token untuk kode promo ${cleanCode}.`);
      }
      promoDiscount = computePromoDiscount(calc.finalTotal, promo);
      appliedPromoCode = promo.code;
      await ctx.db.patch(promo._id, { usedCount: promo.usedCount + 1 });
    }

    const finalTotal = Math.max(0, calc.finalTotal - promoDiscount);

    let resolvedProofUrl = sanitizeImageUrl(args.proofUrl);
    if (args.proofStorageId) {
      const storageUrl = await ctx.storage.getUrl(args.proofStorageId);
      if (storageUrl) resolvedProofUrl = storageUrl;
    }

    let orderCode = generateRandomCode("ORD", [4, 4]);
    while (
      await ctx.db
        .query("tokenOrders")
        .withIndex("by_orderCode", (q) => q.eq("orderCode", orderCode))
        .unique()
    ) {
      orderCode = generateRandomCode("ORD", [4, 4]);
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

    const orderId = await ctx.db.insert("tokenOrders", {
      orderCode,
      userId: user._id,
      orderType: args.orderType,
      quantity: calc.qty,
      unitPrice: BASE_TOKEN_PRICE,
      subtotal: calc.subtotal,
      discountRate: calc.discountRate,
      discountAmount: calc.discountAmount,
      promoCode: appliedPromoCode,
      promoDiscount: promoDiscount > 0 ? promoDiscount : undefined,
      finalTotal,
      note: args.note?.trim().slice(0, 300),
      proofUrl: resolvedProofUrl,
      proofStorageId: args.proofStorageId,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });

    const ticketId = await ctx.db.insert("tickets", {
      ticketCode,
      userId: user._id,
      category: "token_order",
      subject: `Order ${calc.qty} Token (${orderCode})`,
      relatedOrderId: orderId,
      status: "open",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(orderId, { ticketId });

    const discLabel =
      calc.discountAmount > 0
        ? `Diskon Paket 5%: -Rp ${calc.discountAmount.toLocaleString("id-ID")}`
        : "Diskon Paket: Rp 0 (Harga Normal Manual)";
    const promoLabel =
      appliedPromoCode && promoDiscount > 0
        ? `\n• Kode Promo (${appliedPromoCode}): -Rp ${promoDiscount.toLocaleString("id-ID")}`
        : "";

    await ctx.db.insert("ticketMessages", {
      ticketId,
      senderId: user._id,
      senderName: user.displayName,
      senderRole: user.role,
      body: `Halo Admin/Staff, saya memesan ${calc.qty} token (${args.orderType === "package" ? "Paket" : "Manual"}).\n• Subtotal: Rp ${calc.subtotal.toLocaleString("id-ID")}\n• ${discLabel}${promoLabel}\n• Total Bayar: Rp ${finalTotal.toLocaleString("id-ID")}${args.note ? `\n• Catatan: ${args.note.trim()}` : ""}${resolvedProofUrl ? "\n• Bukti pembayaran terlampir di bawah." : "\n• (Bukti pembayaran belum dilampirkan, dapat dikirim di chat ini.)"}`,
      messageType: resolvedProofUrl ? "payment_proof" : "text",
      attachmentUrl: resolvedProofUrl,
      attachmentStorageId: args.proofStorageId,
      createdAt: now,
    });

    await notifyAllStaffAndAdmin(ctx, {
      type: "token_order",
      title: `Order Token Baru (${orderCode})`,
      message: `@${user.username} memesan ${calc.qty} token — Rp ${finalTotal.toLocaleString("id-ID")}`,
      linkUrl: `/tickets/${ticketCode}`,
    });

    return {
      orderId,
      orderCode,
      ticketId,
      ticketCode,
      ...calc,
      promoCode: appliedPromoCode,
      promoDiscount,
      finalTotal,
    };
  },
});

export const listOrdersForAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireStaffOrAdmin(ctx, args.sessionToken);
    const orders = await ctx.db.query("tokenOrders").order("desc").take(150);
    return await Promise.all(
      orders.map(async (o) => {
        const buyer = await ctx.db.get(o.userId);
        const ticket = o.ticketId ? await ctx.db.get(o.ticketId) : null;
        return {
          ...o,
          buyerUsername: buyer?.username ?? "unknown",
          buyerDisplayName: buyer?.displayName ?? "Unknown",
          ticketCode: ticket?.ticketCode ?? null,
        };
      })
    );
  },
});

export const approveOrderAndIssueTokens = mutation({
  args: {
    sessionToken: v.string(),
    orderId: v.id("tokenOrders"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Pesanan token tidak ditemukan.");
    if (order.status !== "pending") {
      throw new Error(`Pesanan sudah berstatus ${order.status}.`);
    }

    const now = Date.now();
    const generatedCodes: string[] = [];

    for (let i = 0; i < order.quantity; i++) {
      let code = generateRandomCode("TBRK", [4, 4]);
      while (
        await ctx.db
          .query("tokens")
          .withIndex("by_code", (q) => q.eq("code", code))
          .unique()
      ) {
        code = generateRandomCode("TBRK", [4, 4]);
      }

      await ctx.db.insert("tokens", {
        code,
        ownerId: order.userId,
        orderId: order._id,
        issuedBy: admin._id,
        status: "active",
        createdAt: now,
      });
      generatedCodes.push(code);
    }

    await ctx.db.patch(order._id, {
      status: "approved",
      approvedBy: admin._id,
      approvedAt: now,
      updatedAt: now,
    });

    if (order.ticketId) {
      await ctx.db.insert("ticketMessages", {
        ticketId: order.ticketId,
        senderId: admin._id,
        senderName: admin.displayName,
        senderRole: admin.role,
        body: `✅ Pembayaran diverifikasi! ${generatedCodes.length} token acak telah dikirim ke Dompet Token Anda:\n\n${generatedCodes.join("\n")}`,
        messageType: "token_grant",
        createdAt: now,
      });

      await ctx.db.patch(order.ticketId, {
        status: "resolved",
        assignedStaffId: admin._id,
        updatedAt: now,
      });
    }

    await createNotification(ctx, {
      userId: order.userId,
      type: "token_approved",
      title: `Token Disetujui! (+${generatedCodes.length})`,
      message: `Pesanan ${order.orderCode} sudah diverifikasi. Token acak Anda siap digunakan di Dompet Token.`,
      linkUrl: "/tokens",
    });

    await writeAuditLog(
      ctx,
      admin,
      "APPROVE_TOKEN_ORDER",
      "tokenOrders",
      String(order._id),
      `Menyetujui ${order.orderCode} dan menerbitkan ${generatedCodes.length} token`
    );

    return { generatedCodes };
  },
});

export const rejectOrder = mutation({
  args: {
    sessionToken: v.string(),
    orderId: v.id("tokenOrders"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const order = await ctx.db.get(args.orderId);
    if (!order) throw new Error("Pesanan token tidak ditemukan.");
    if (order.status !== "pending") {
      throw new Error(`Pesanan sudah berstatus ${order.status}.`);
    }

    const now = Date.now();
    await ctx.db.patch(order._id, {
      status: "rejected",
      updatedAt: now,
    });

    if (order.ticketId) {
      await ctx.db.insert("ticketMessages", {
        ticketId: order.ticketId,
        senderId: admin._id,
        senderName: admin.displayName,
        senderRole: admin.role,
        body: `❌ Pesanan ${order.orderCode} ditolak.${args.reason ? ` Alasan: ${args.reason}` : ""}`,
        messageType: "system",
        createdAt: now,
      });
      await ctx.db.patch(order.ticketId, { updatedAt: now });
    }

    await createNotification(ctx, {
      userId: order.userId,
      type: "token_rejected",
      title: `Pesanan Token Ditolak (${order.orderCode})`,
      message: args.reason || "Silakan cek room chat ticket Anda untuk detail lebih lanjut.",
      linkUrl: order.ticketId ? "/tickets" : "/tokens",
    });

    await writeAuditLog(
      ctx,
      admin,
      "REJECT_TOKEN_ORDER",
      "tokenOrders",
      String(order._id),
      `Menolak pesanan ${order.orderCode}`
    );
  },
});

export const issueDirectTokens = mutation({
  args: {
    sessionToken: v.string(),
    username: v.string(),
    quantity: v.number(),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const qty = Math.min(100, Math.max(1, Math.floor(args.quantity)));
    const target = await ctx.db
      .query("users")
      .withIndex("by_username", (q) =>
        q.eq("username", args.username.toLowerCase().trim())
      )
      .unique();
    if (!target) throw new Error("Pengguna tidak ditemukan.");

    const now = Date.now();
    const codes: string[] = [];
    for (let i = 0; i < qty; i++) {
      let code = generateRandomCode("TBRK", [4, 4]);
      while (
        await ctx.db
          .query("tokens")
          .withIndex("by_code", (q) => q.eq("code", code))
          .unique()
      ) {
        code = generateRandomCode("TBRK", [4, 4]);
      }
      await ctx.db.insert("tokens", {
        code,
        ownerId: target._id,
        issuedBy: admin._id,
        status: "active",
        createdAt: now,
      });
      codes.push(code);
    }

    await createNotification(ctx, {
      userId: target._id,
      type: "token_approved",
      title: `Anda Menerima +${qty} Token!`,
      message: `Admin @${admin.username} menerbitkan ${qty} token langsung ke dompet Anda.`,
      linkUrl: "/tokens",
    });

    await writeAuditLog(
      ctx,
      admin,
      "ISSUE_DIRECT_TOKEN",
      "users",
      String(target._id),
      `Menerbitkan ${qty} token langsung untuk @${target.username}`
    );

    return { codes, username: target.username };
  },
});