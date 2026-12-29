import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";

type AnyCtx = QueryCtx | MutationCtx;

export async function getUserFromSession(
  ctx: AnyCtx,
  sessionToken?: string | null
): Promise<Doc<"users"> | null> {
  if (!sessionToken || sessionToken.trim().length < 16) return null;

  const session = await ctx.db
    .query("sessions")
    .withIndex("by_token", (q) => q.eq("token", sessionToken.trim()))
    .unique();

  if (!session || session.expiresAt < Date.now()) {
    return null;
  }

  const user = await ctx.db.get(session.userId);
  if (!user || user.isBanned) return null;
  return user;
}

export async function requireUser(
  ctx: AnyCtx,
  sessionToken?: string | null
): Promise<Doc<"users">> {
  const user = await getUserFromSession(ctx, sessionToken);
  if (!user) {
    throw new Error("Sesi tidak valid atau sudah berakhir. Silakan login terlebih dahulu.");
  }
  return user;
}

export async function requireStaffOrAdmin(
  ctx: AnyCtx,
  sessionToken?: string | null
): Promise<Doc<"users">> {
  const user = await requireUser(ctx, sessionToken);
  if (user.role !== "admin" && user.role !== "staff") {
    throw new Error("Akses ditolak: hanya Staff atau Admin yang diizinkan.");
  }
  return user;
}

export async function requireAdmin(
  ctx: AnyCtx,
  sessionToken?: string | null
): Promise<Doc<"users">> {
  const user = await requireUser(ctx, sessionToken);
  if (user.role !== "admin") {
    throw new Error("Akses ditolak: hanya Admin yang diizinkan.");
  }
  return user;
}

export function canEditRoom(user: Doc<"users"> | null, room: Doc<"rooms">): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.role === "staff") return true;
  if (room.ownerId === user._id) return true;
  return room.editorIds.includes(user._id);
}

export function requireRoomEditor(user: Doc<"users">, room: Doc<"rooms">): void {
  if (!canEditRoom(user, room)) {
    throw new Error("Anda tidak memiliki izin untuk mengedit room ini.");
  }
}

export function requireRoomOwner(user: Doc<"users">, room: Doc<"rooms">): void {
  if (user.role !== "admin" && room.ownerId !== user._id) {
    throw new Error("Hanya pemilik room atau Admin yang dapat melakukan aksi ini.");
  }
}

export async function writeAuditLog(
  ctx: MutationCtx,
  actor: Doc<"users">,
  action: string,
  targetType: string,
  targetId: string,
  detail: string
) {
  await ctx.db.insert("auditLogs", {
    actorId: actor._id,
    actorUsername: actor.username,
    action,
    targetType,
    targetId,
    detail,
    createdAt: Date.now(),
  });
}

export async function createNotification(
  ctx: MutationCtx,
  args: {
    userId: Id<"users">;
    type: Doc<"notifications">["type"];
    title: string;
    message: string;
    linkUrl: string;
  }
) {
  await ctx.db.insert("notifications", {
    userId: args.userId,
    type: args.type,
    title: args.title.slice(0, 80),
    message: args.message.slice(0, 220),
    linkUrl: args.linkUrl,
    isRead: false,
    createdAt: Date.now(),
  });
}

export async function notifyAllStaffAndAdmin(
  ctx: MutationCtx,
  args: {
    type: Doc<"notifications">["type"];
    title: string;
    message: string;
    linkUrl: string;
    excludeUserId?: Id<"users">;
  }
) {
  const admins = await ctx.db
    .query("users")
    .withIndex("by_role", (q) => q.eq("role", "admin"))
    .collect();
  const staffs = await ctx.db
    .query("users")
    .withIndex("by_role", (q) => q.eq("role", "staff"))
    .collect();

  const recipients = [...admins, ...staffs].filter(
    (u) => !u.isBanned && u._id !== args.excludeUserId
  );

  for (const r of recipients) {
    await createNotification(ctx, {
      userId: r._id,
      type: args.type,
      title: args.title,
      message: args.message,
      linkUrl: args.linkUrl,
    });
  }
}
