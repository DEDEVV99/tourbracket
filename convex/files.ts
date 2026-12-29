import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireUser } from "./lib/authz";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);
const MAX_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB

export const generateUploadUrl = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    fileType: v.optional(v.string()),
    fileSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    if (args.sessionToken) {
      await requireUser(ctx, args.sessionToken);
    }
    if (args.fileType && !ALLOWED_TYPES.has(args.fileType.toLowerCase())) {
      throw new Error("Format file tidak didukung. Gunakan JPG, PNG, atau WebP.");
    }
    if (args.fileSize && args.fileSize > MAX_FILE_SIZE_BYTES) {
      throw new Error("Ukuran file maksimal 3 MB.");
    }
    return await ctx.storage.generateUploadUrl();
  },
});

export const getPublicUrl = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});
