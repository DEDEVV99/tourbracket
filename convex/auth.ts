import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getUserFromSession, requireUser } from "./lib/authz";
import {
  hashPassword,
  randomSaltHex,
  randomSessionToken,
  verifyPassword,
} from "./lib/crypto";
import { normalizeUsername } from "./authCallbacks";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_LOGIN_FAILS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 menit

export function normalizePhoneNumber(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

export const viewer = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await getUserFromSession(ctx, args.sessionToken);
    if (!user) return null;

    const activeTokens = await ctx.db
      .query("tokens")
      .withIndex("by_owner_status", (q) =>
        q.eq("ownerId", user._id).eq("status", "active")
      )
      .collect();

    return {
      _id: user._id,
      username: user.username,
      email: user.email,
      phoneNumber: user.phoneNumber ?? "",
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      role: user.role,
      mustChangePassword: Boolean(user.mustChangePassword),
      activeTokenCount: activeTokens.length,
      createdAt: user.createdAt,
    };
  },
});

export const heartbeat = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const user = await getUserFromSession(ctx, args.sessionToken);
    if (!user) return;
    await ctx.db.patch(user._id, { lastSeenAt: Date.now() });
  },
});

export const register = mutation({
  args: {
    username: v.string(),
    email: v.string(),
    phoneNumber: v.string(),
    displayName: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const cleanUsername = normalizeUsername(args.username);
    const cleanEmail = args.email.trim().toLowerCase();
    const cleanPhone = normalizePhoneNumber(args.phoneNumber);
    const cleanDisplay = args.displayName.trim().slice(0, 50);

    if (cleanUsername.length < 3) {
      throw new Error("Username minimal 3 karakter (huruf, angka, atau underscore).");
    }
    if (!cleanEmail.includes("@")) {
      throw new Error("Format email tidak valid.");
    }
    if (cleanPhone.length < 10 || cleanPhone.length > 15) {
      throw new Error("Nomor WhatsApp aktif tidak valid (contoh: 081234567890).");
    }
    if (args.password.length < 6) {
      throw new Error("Kata sandi minimal 6 karakter.");
    }

    const existingUsername = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", cleanUsername))
      .unique();
    if (existingUsername) {
      throw new Error("Username sudah digunakan. Silakan pilih username lain.");
    }

    const existingEmail = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", cleanEmail))
      .unique();
    if (existingEmail) {
      throw new Error("Email sudah terdaftar.");
    }

    const anyExistingUser = await ctx.db.query("users").first();
    const role = anyExistingUser ? "user" : "admin";

    const salt = randomSaltHex(16);
    const passwordHash = await hashPassword(args.password, salt);
    const now = Date.now();

    const userId = await ctx.db.insert("users", {
      username: cleanUsername,
      email: cleanEmail,
      phoneNumber: cleanPhone,
      displayName: cleanDisplay || cleanUsername,
      passwordHash,
      salt,
      role,
      isBanned: false,
      mustChangePassword: false,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const token = randomSessionToken();
    await ctx.db.insert("sessions", {
      userId,
      token,
      expiresAt: now + SESSION_TTL_MS,
      createdAt: now,
    });

    return { sessionToken: token, username: cleanUsername, role };
  },
});

export const login = mutation({
  args: {
    identifier: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args) => {
    const id = args.identifier.trim().toLowerCase();
    const now = Date.now();

    // Cek rate limit brute-force
    const attempt = await ctx.db
      .query("loginAttempts")
      .withIndex("by_identifier", (q) => q.eq("identifier", id))
      .unique();

    if (attempt?.lockedUntil && attempt.lockedUntil > now) {
      const waitMin = Math.ceil((attempt.lockedUntil - now) / 60000);
      throw new Error(
        `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitMin} menit.`
      );
    }

    let user = await ctx.db
      .query("users")
      .withIndex("by_username", (q) => q.eq("username", id))
      .unique();

    if (!user) {
      user = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", id))
        .unique();
    }

    const recordFailure = async () => {
      const nextCount = (attempt?.failCount ?? 0) + 1;
      const lockedUntil =
        nextCount >= MAX_LOGIN_FAILS ? now + LOCK_DURATION_MS : undefined;
      if (attempt) {
        await ctx.db.patch(attempt._id, {
          failCount: nextCount >= MAX_LOGIN_FAILS ? 0 : nextCount,
          lockedUntil,
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("loginAttempts", {
          identifier: id,
          failCount: nextCount,
          lockedUntil,
          updatedAt: now,
        });
      }
    };

    if (!user) {
      await recordFailure();
      throw new Error("Username/email atau kata sandi salah.");
    }
    if (user.isBanned) {
      throw new Error("Akun ini sedang dinonaktifkan. Hubungi admin melalui ticket.");
    }

    const ok = await verifyPassword(args.password, user.salt, user.passwordHash);
    if (!ok) {
      await recordFailure();
      throw new Error("Username/email atau kata sandi salah.");
    }

    // Reset rate limit saat sukses login
    if (attempt) {
      await ctx.db.delete(attempt._id);
    }

    await ctx.db.patch(user._id, { lastSeenAt: now });
    const token = randomSessionToken();
    await ctx.db.insert("sessions", {
      userId: user._id,
      token,
      expiresAt: now + SESSION_TTL_MS,
      createdAt: now,
    });

    return {
      sessionToken: token,
      username: user.username,
      role: user.role,
      mustChangePassword: Boolean(user.mustChangePassword),
    };
  },
});

export const logout = mutation({
  args: { sessionToken: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_token", (q) => q.eq("token", args.sessionToken))
      .unique();
    if (session) {
      await ctx.db.delete(session._id);
    }
  },
});

export const changePassword = mutation({
  args: {
    sessionToken: v.string(),
    currentPassword: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    if (args.newPassword.length < 6) {
      throw new Error("Kata sandi baru minimal 6 karakter.");
    }
    const ok = await verifyPassword(
      args.currentPassword,
      user.salt,
      user.passwordHash
    );
    if (!ok) {
      throw new Error("Kata sandi saat ini tidak sesuai.");
    }

    const salt = randomSaltHex(16);
    const passwordHash = await hashPassword(args.newPassword, salt);

    await ctx.db.patch(user._id, {
      salt,
      passwordHash,
      mustChangePassword: false,
      updatedAt: Date.now(),
    });

    // Cabut seluruh sesi lama di perangkat lain demi keamanan
    const allSessions = await ctx.db
      .query("sessions")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    for (const s of allSessions) {
      if (s.token !== args.sessionToken.trim()) {
        await ctx.db.delete(s._id);
      }
    }

    return { success: true };
  },
});
