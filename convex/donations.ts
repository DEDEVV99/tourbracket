import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getUserFromSession, requireAdmin } from "./lib/authz";
import { sanitizeImageUrl } from "./lib/imageUrl";

function getCurrentQuarterRange(nowMs: number) {
  const d = new Date(nowMs);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth(); // 0..11
  const qIndex = Math.floor(month / 3); // 0..3
  const startMonth = qIndex * 3;
  const startMs = Date.UTC(year, startMonth, 1, 0, 0, 0, 0);
  const endMs = Date.UTC(year, startMonth + 3, 1, 0, 0, 0, 0);
  const names = ["Jan–Mar", "Apr–Jun", "Jul–Sep", "Okt–Des"];
  return {
    label: `Q${qIndex + 1} ${year} (${names[qIndex]})`,
    startMs,
    endMs,
  };
}

export const submitDonation = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    donorName: v.string(),
    amount: v.number(),
    message: v.optional(v.string()),
    purpose: v.union(v.literal("support"), v.literal("pro_upgrade")),
    proofUrl: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.amount < 1000) {
      throw new Error("Nominal minimal dukungan adalah Rp 1.000.");
    }
    const viewer = await getUserFromSession(ctx, args.sessionToken);

    return await ctx.db.insert("donations", {
      userId: viewer?._id,
      donorName: args.donorName.trim().slice(0, 50) || "Anonim",
      amount: Math.floor(args.amount),
      message: args.message?.trim().slice(0, 200),
      method: "qris",
      purpose: args.purpose,
      proofUrl: sanitizeImageUrl(args.proofUrl),
      status: "pending",
      createdAt: Date.now(),
    });
  },
});

export const listRecentVerified = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("donations")
      .withIndex("by_status", (q) => q.eq("status", "verified"))
      .order("desc")
      .take(10);
  },
});

export const listAllForAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    return await ctx.db.query("donations").order("desc").take(100);
  },
});

export const verifyDonation = mutation({
  args: {
    sessionToken: v.string(),
    donationId: v.id("donations"),
    decision: v.union(v.literal("verified"), v.literal("rejected")),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const donation = await ctx.db.get(args.donationId);
    if (!donation) throw new Error("Data donasi tidak ditemukan.");
    await ctx.db.patch(donation._id, {
      status: args.decision,
      verifiedAt: Date.now(),
      verifiedBy: admin._id,
    });
  },
});

export const getSpenderLeaderboard = query({
  args: {},
  handler: async (ctx) => {
    const quarter = getCurrentQuarterRange(Date.now());

    const verifiedDonations = await ctx.db
      .query("donations")
      .withIndex("by_status", (q) => q.eq("status", "verified"))
      .collect();

    const donorMap = new Map<string, { name: string; total: number; count: number }>();
    for (const d of verifiedDonations) {
      const ts = d.verifiedAt ?? d.createdAt;
      if (ts < quarter.startMs || ts >= quarter.endMs) continue;
      const key = d.userId ? `u:${d.userId}` : `n:${d.donorName.toLowerCase().trim()}`;
      const existing = donorMap.get(key) ?? { name: d.donorName, total: 0, count: 0 };
      existing.total += d.amount;
      existing.count += 1;
      donorMap.set(key, existing);
    }
    const topDonors = Array.from(donorMap.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    const approvedOrders = await ctx.db
      .query("tokenOrders")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .collect();

    const buyerMap = new Map<
      string,
      { username: string; displayName: string; totalSpent: number; totalTokens: number }
    >();
    for (const o of approvedOrders) {
      const key = String(o.userId);
      let entry = buyerMap.get(key);
      if (!entry) {
        const u = await ctx.db.get(o.userId);
        entry = {
          username: u?.username ?? "user",
          displayName: u?.displayName ?? "User",
          totalSpent: 0,
          totalTokens: 0,
        };
      }
      entry.totalSpent += o.finalTotal;
      entry.totalTokens += o.quantity;
      buyerMap.set(key, entry);
    }
    const topTokenBuyers = Array.from(buyerMap.values())
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 10);

    return {
      donorPeriodLabel: quarter.label,
      topDonors,
      topTokenBuyers,
    };
  },
});
