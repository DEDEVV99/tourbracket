import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  getUserFromSession,
  requireAdmin,
  requireStaffOrAdmin,
  requireUser,
  writeAuditLog,
} from "./lib/authz";
import { sanitizeImageUrl } from "./lib/imageUrl";
import { normalizeUsername } from "./authCallbacks";
import { generateTempPassword, hashPassword, randomSaltHex } from "./lib/crypto";

export const getByUsername = query({
  args: {
    username: v.string(),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", args.username.toLowerCase()))
      .unique();
    if (!user) return null;

    const viewer = await getUserFromSession(ctx, args.sessionToken);

    const ownedRooms = await ctx.db
      .query("rooms")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();

    const activeTokens = await ctx.db
      .query("tokens")
      .withIndex("by_owner_status", (q) =>
        q.eq("ownerId", user._id).eq("status", "active")
      )
      .collect();

    const followers = await ctx.db
      .query("follows")
      .withIndex("by_following", (q) => q.eq("followingId", user._id))
      .collect();

    const following = await ctx.db
      .query("follows")
      .withIndex("by_follower", (q) => q.eq("followerId", user._id))
      .collect();

    let followDoc = null;
    if (viewer && viewer._id !== user._id) {
      followDoc = await ctx.db
        .query("follows")
        .withIndex("by_pair", (q) =>
          q.eq("followerId", viewer._id).eq("followingId", user._id)
        )
        .unique();
    }

    const now = Date.now();
    return {
      _id: user._id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      role: user.role,
      activeTokenCount:
        viewer && (viewer.role === "admin" || viewer.role === "staff")
          ? activeTokens.length
          : null,
      followerCount: followers.length,
      followingCount: following.length,
      isFollowing: Boolean(followDoc),
      notifyOnNewRoom: followDoc ? followDoc.notifyOnNewRoom : false,
      isOnline: Boolean(user.lastSeenAt && now - user.lastSeenAt < 5 * 60 * 1000),
      lastSeenAt: user.lastSeenAt ?? user.updatedAt,
      createdAt: user.createdAt,
      rooms: ownedRooms.sort((a, b) => b.updatedAt - a.updatedAt),
    };
  },
});

export const updateProfile = mutation({
  args: {
    sessionToken: v.string(),
    displayName: v.string(),
    username: v.string(),
    bio: v.optional(v.string()),
    avatarUrl: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const nextUsername = normalizeUsername(args.username);
    if (nextUsername.length < 3) {
      throw new Error("Username minimal 3 karakter.");
    }

    if (nextUsername !== user.username) {
      const taken = await ctx.db
        .query("users")
        .withIndex("by_username", (q) => q.eq("username", nextUsername))
        .unique();
      if (taken) {
        throw new Error("Username sudah digunakan pengguna lain.");
      }
    }

    let nextAvatarUrl = sanitizeImageUrl(args.avatarUrl) ?? user.avatarUrl;
    if (args.avatarStorageId) {
      const url = await ctx.storage.getUrl(args.avatarStorageId);
      if (url) nextAvatarUrl = url;
    }

    await ctx.db.patch(user._id, {
      displayName: args.displayName.trim().slice(0, 50) || user.displayName,
      username: nextUsername,
      bio: args.bio?.trim().slice(0, 220),
      avatarUrl: nextAvatarUrl,
      avatarStorageId: args.avatarStorageId ?? user.avatarStorageId,
      updatedAt: Date.now(),
    });

    return { username: nextUsername, avatarUrl: nextAvatarUrl };
  },
});

export const listAllForAdmin = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireStaffOrAdmin(ctx, args.sessionToken);
    const users = await ctx.db.query("users").order("desc").take(200);
    return users.map((u) => ({
      _id: u._id,
      username: u.username,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      isBanned: u.isBanned,
      createdAt: u.createdAt,
    }));
  },
});

export const setUserRole = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id("users"),
    role: v.union(v.literal("admin"), v.literal("staff"), v.literal("user")),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("Pengguna tidak ditemukan.");

    await ctx.db.patch(args.userId, {
      role: args.role,
      updatedAt: Date.now(),
    });

    await writeAuditLog(
      ctx,
      admin,
      "SET_USER_ROLE",
      "users",
      String(args.userId),
      `Mengubah role @${target.username} dari ${target.role} menjadi ${args.role}`
    );
  },
});

export const toggleBan = mutation({
  args: {
    sessionToken: v.string(),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx, args.sessionToken);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("Pengguna tidak ditemukan.");
    if (target._id === admin._id) {
      throw new Error("Tidak dapat menonaktifkan akun sendiri.");
    }

    const nextBanned = !target.isBanned;
    await ctx.db.patch(args.userId, {
      isBanned: nextBanned,
      updatedAt: Date.now(),
    });

    await writeAuditLog(
      ctx,
      admin,
      nextBanned ? "BAN_USER" : "UNBAN_USER",
      "users",
      String(args.userId),
      `${nextBanned ? "Menonaktifkan" : "Mengaktifkan kembali"} akun @${target.username}`
    );
  },
});

export const adminResetPasswordViaTicket = mutation({
  args: {
    sessionToken: v.string(),
    ticketId: v.id("tickets"),
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const staff = await requireStaffOrAdmin(ctx, args.sessionToken);
    const target = await ctx.db.get(args.targetUserId);
    if (!target) throw new Error("Pengguna target tidak ditemukan.");

    const tempPassword = generateTempPassword();
    const salt = randomSaltHex(16);
    const passwordHash = await hashPassword(tempPassword, salt);
    const now = Date.now();

    await ctx.db.patch(target._id, {
      salt,
      passwordHash,
      mustChangePassword: true,
      updatedAt: now,
    });

    const oldSessions = await ctx.db
      .query("sessions")
      .withIndex("by_user", (q) => q.eq("userId", target._id))
      .collect();
    for (const s of oldSessions) {
      await ctx.db.delete(s._id);
    }

    await ctx.db.insert("ticketMessages", {
      ticketId: args.ticketId,
      senderId: staff._id,
      senderName: staff.displayName,
      senderRole: staff.role,
      body: `Kata sandi sementara untuk @${target.username} telah dibuat:\n\n${tempPassword}\n\nSilakan login dengan sandi ini lalu segera ganti di halaman Profil.`,
      messageType: "password_reset",
      createdAt: now,
    });

    await ctx.db.patch(args.ticketId, {
      status: "resolved",
      assignedStaffId: staff._id,
      updatedAt: now,
    });

    await writeAuditLog(
      ctx,
      staff,
      "RESET_PASSWORD",
      "users",
      String(target._id),
      `Reset sandi manual untuk @${target.username} via ticket ${args.ticketId}`
    );

    return { tempPassword };
  },
});

export const listAuditLogs = query({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    return await ctx.db
      .query("auditLogs")
      .withIndex("by_createdAt")
      .order("desc")
      .take(100);
  },
});
