import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getUserFromSession, requireUser } from "./lib/authz";
import { sanitizeImageUrl } from "./lib/imageUrl";

const FREE_POST_LIMIT = 5;

export const getMyPostQuota = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await getUserFromSession(ctx, args.sessionToken);
    if (!user) return null;

    const myPosts = await ctx.db
      .query("posts")
      .withIndex("by_author", (q) => q.eq("authorId", user._id))
      .collect();

    const activeTokens = await ctx.db
      .query("tokens")
      .withIndex("by_owner_status", (q) =>
        q.eq("ownerId", user._id).eq("status", "active")
      )
      .collect();

    const usedCount = myPosts.length;
    const isAdmin = user.role === "admin";
    return {
      usedCount,
      freeLimit: FREE_POST_LIMIT,
      requiresToken: !isAdmin && usedCount >= FREE_POST_LIMIT,
      isAdmin,
      activeTokens: activeTokens.map((t) => ({ _id: t._id, code: t.code })),
    };
  },
});

export const listFeed = query({
  args: {
    sessionToken: v.optional(v.string()),
    authorUsername: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const viewer = await getUserFromSession(ctx, args.sessionToken);
    const maxItems = Math.min(Math.max(args.limit ?? 20, 1), 60);

    let posts;
    if (args.authorUsername) {
      const target = await ctx.db
        .query("users")
        .withIndex("by_username", (q) =>
          q.eq("username", args.authorUsername!.trim().toLowerCase())
        )
        .unique();
      if (!target) return [];
      posts = await ctx.db
        .query("posts")
        .withIndex("by_author", (q) => q.eq("authorId", target._id))
        .order("desc")
        .take(maxItems);
    } else {
      posts = await ctx.db
        .query("posts")
        .withIndex("by_createdAt")
        .order("desc")
        .take(maxItems);
    }

    return await Promise.all(
      posts.map(async (p) => {
        const author = await ctx.db.get(p.authorId);
        const linkedRoom = p.linkedRoomId
          ? await ctx.db.get(p.linkedRoomId)
          : null;
        let isLiked = false;
        if (viewer) {
          const likeDoc = await ctx.db
            .query("postLikes")
            .withIndex("by_post_user", (q) =>
              q.eq("postId", p._id).eq("userId", viewer._id)
            )
            .unique();
          isLiked = Boolean(likeDoc);
        }
        return {
          _id: p._id,
          caption: p.caption,
          imageUrl: p.imageUrl,
          likeCount: p.likeCount,
          commentCount: p.commentCount,
          shareCount: p.shareCount,
          createdAt: p.createdAt,
          isLiked,
          canDelete: Boolean(
            viewer &&
              (viewer._id === p.authorId ||
                viewer.role === "admin" ||
                viewer.role === "staff")
          ),
          author: author
            ? {
                _id: author._id,
                username: author.username,
                displayName: author.displayName,
                avatarUrl: author.avatarUrl,
                role: author.role,
              }
            : null,
          linkedRoom: linkedRoom
            ? {
                _id: linkedRoom._id,
                code: linkedRoom.code,
                title: linkedRoom.title,
                game: linkedRoom.game,
                bracketSize: linkedRoom.bracketSize,
                status: linkedRoom.status,
              }
            : null,
        };
      })
    );
  },
});

export const createPost = mutation({
  args: {
    sessionToken: v.string(),
    caption: v.string(),
    imageUrl: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    linkedRoomId: v.optional(v.id("rooms")),
    tokenCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const caption = args.caption.trim().slice(0, 1500);
    if (!caption) {
      throw new Error("Caption postingan tidak boleh kosong.");
    }

    const myPosts = await ctx.db
      .query("posts")
      .withIndex("by_author", (q) => q.eq("authorId", user._id))
      .collect();

    const needsToken = user.role !== "admin" && myPosts.length >= FREE_POST_LIMIT;
    let usedTokenId = undefined;

    if (needsToken) {
      const cleanedCode = (args.tokenCode ?? "").trim().toUpperCase();
      if (!cleanedCode) {
        throw new Error(
          `Batas ${FREE_POST_LIMIT} postingan gratis sudah habis. Masukkan 1 Token aktif untuk membuat postingan ke-${myPosts.length + 1}.`
        );
      }
      const tokenDoc = await ctx.db
        .query("tokens")
        .withIndex("by_code", (q) => q.eq("code", cleanedCode))
        .unique();
      if (!tokenDoc || tokenDoc.ownerId !== user._id) {
        throw new Error("Token tidak ditemukan atau bukan milik akun Anda.");
      }
      if (tokenDoc.status !== "active") {
        throw new Error("Token tersebut sudah terpakai atau dicabut.");
      }
      usedTokenId = tokenDoc._id;
      await ctx.db.patch(tokenDoc._id, {
        status: "used",
        usedAt: Date.now(),
      });
    }

    let resolvedImageUrl = sanitizeImageUrl(args.imageUrl);
    if (args.imageStorageId) {
      const storageUrl = await ctx.storage.getUrl(args.imageStorageId);
      if (storageUrl) resolvedImageUrl = storageUrl;
    }

    const now = Date.now();
    const postId = await ctx.db.insert("posts", {
      authorId: user._id,
      caption,
      imageUrl: resolvedImageUrl,
      imageStorageId: args.imageStorageId,
      linkedRoomId: args.linkedRoomId,
      usedTokenId,
      likeCount: 0,
      commentCount: 0,
      shareCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    return { postId, usedToken: Boolean(usedTokenId) };
  },
});

export const toggleLike = mutation({
  args: {
    sessionToken: v.string(),
    postId: v.id("posts"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const post = await ctx.db.get(args.postId);
    if (!post) throw new Error("Postingan tidak ditemukan.");

    const existing = await ctx.db
      .query("postLikes")
      .withIndex("by_post_user", (q) =>
        q.eq("postId", post._id).eq("userId", user._id)
      )
      .unique();

    if (existing) {
      await ctx.db.delete(existing._id);
      await ctx.db.patch(post._id, {
        likeCount: Math.max(0, post.likeCount - 1),
      });
      return { liked: false };
    }

    await ctx.db.insert("postLikes", {
      postId: post._id,
      userId: user._id,
      createdAt: Date.now(),
    });
    await ctx.db.patch(post._id, { likeCount: post.likeCount + 1 });
    return { liked: true };
  },
});

export const incrementShare = mutation({
  args: {
    postId: v.id("posts"),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const post = await ctx.db.get(args.postId);
    if (!post) return { counted: false };
    const viewer = await getUserFromSession(ctx, args.sessionToken);
    if (!viewer) {
      return { counted: false, reason: "login_required" };
    }

    const existing = await ctx.db
      .query("postShares")
      .withIndex("by_post_user", (q) =>
        q.eq("postId", post._id).eq("userId", viewer._id)
      )
      .unique();

    if (existing) {
      return { counted: false, alreadyShared: true };
    }

    await ctx.db.insert("postShares", {
      postId: post._id,
      userId: viewer._id,
      createdAt: Date.now(),
    });
    await ctx.db.patch(post._id, { shareCount: post.shareCount + 1 });
    return { counted: true };
  },
});

export const listComments = query({
  args: { postId: v.id("posts") },
  handler: async (ctx, args) => {
    const comments = await ctx.db
      .query("postComments")
      .withIndex("by_post", (q) => q.eq("postId", args.postId))
      .collect();

    return await Promise.all(
      comments
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(async (c) => {
          const author = await ctx.db.get(c.authorId);
          return {
            _id: c._id,
            body: c.body,
            createdAt: c.createdAt,
            author: author
              ? {
                  username: author.username,
                  displayName: author.displayName,
                  role: author.role,
                }
              : null,
          };
        })
    );
  },
});

export const addComment = mutation({
  args: {
    sessionToken: v.string(),
    postId: v.id("posts"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const post = await ctx.db.get(args.postId);
    if (!post) throw new Error("Postingan tidak ditemukan.");

    const text = args.body.trim().slice(0, 600);
    if (!text) throw new Error("Komentar tidak boleh kosong.");

    await ctx.db.insert("postComments", {
      postId: post._id,
      authorId: user._id,
      body: text,
      createdAt: Date.now(),
    });
    await ctx.db.patch(post._id, { commentCount: post.commentCount + 1 });
  },
});

export const deletePost = mutation({
  args: {
    sessionToken: v.string(),
    postId: v.id("posts"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.sessionToken);
    const post = await ctx.db.get(args.postId);
    if (!post) throw new Error("Postingan tidak ditemukan.");

    const allowed =
      post.authorId === user._id ||
      user.role === "admin" ||
      user.role === "staff";
    if (!allowed) {
      throw new Error("Anda tidak memiliki izin menghapus postingan ini.");
    }

    const likes = await ctx.db
      .query("postLikes")
      .withIndex("by_post", (q) => q.eq("postId", post._id))
      .collect();
    for (const l of likes) await ctx.db.delete(l._id);

    const shares = await ctx.db
      .query("postShares")
      .withIndex("by_post", (q) => q.eq("postId", post._id))
      .collect();
    for (const s of shares) await ctx.db.delete(s._id);

    const comments = await ctx.db
      .query("postComments")
      .withIndex("by_post", (q) => q.eq("postId", post._id))
      .collect();
    for (const c of comments) await ctx.db.delete(c._id);

    if (post.imageStorageId) {
      await ctx.storage.delete(post.imageStorageId).catch(() => {});
    }

    await ctx.db.delete(post._id);
  },
});
