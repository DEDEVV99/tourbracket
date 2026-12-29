import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    username: v.string(),
    email: v.string(),
    phoneNumber: v.optional(v.string()),
    displayName: v.string(),
    passwordHash: v.string(),
    salt: v.string(),
    avatarUrl: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    bio: v.optional(v.string()),
    role: v.union(v.literal("admin"), v.literal("staff"), v.literal("user")),
    isBanned: v.boolean(),
    mustChangePassword: v.optional(v.boolean()),
    lastSeenAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_username", ["username"])
    .index("by_email", ["email"])
    .index("by_phone", ["phoneNumber"])
    .index("by_role", ["role"]),

  loginAttempts: defineTable({
    identifier: v.string(),
    failCount: v.number(),
    lockedUntil: v.optional(v.number()),
    updatedAt: v.number(),
  }).index("by_identifier", ["identifier"]),

  sessions: defineTable({
    userId: v.id("users"),
    token: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_user", ["userId"]),

  tokenOrders: defineTable({
    orderCode: v.string(),
    userId: v.id("users"),
    orderType: v.union(v.literal("manual"), v.literal("package")),
    quantity: v.number(),
    unitPrice: v.number(),
    subtotal: v.number(),
    discountRate: v.number(),
    discountAmount: v.number(),
    promoCode: v.optional(v.string()),
    promoDiscount: v.optional(v.number()),
    finalTotal: v.number(),
    note: v.optional(v.string()),
    proofUrl: v.optional(v.string()),
    proofStorageId: v.optional(v.id("_storage")),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected")
    ),
    ticketId: v.optional(v.id("tickets")),
    approvedBy: v.optional(v.id("users")),
    approvedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_orderCode", ["orderCode"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"]),

  tokens: defineTable({
    code: v.string(),
    ownerId: v.id("users"),
    orderId: v.optional(v.id("tokenOrders")),
    issuedBy: v.id("users"),
    status: v.union(
      v.literal("active"),
      v.literal("used"),
      v.literal("revoked")
    ),
    usedInRoomId: v.optional(v.id("rooms")),
    createdAt: v.number(),
    usedAt: v.optional(v.number()),
  })
    .index("by_code", ["code"])
    .index("by_owner", ["ownerId"])
    .index("by_owner_status", ["ownerId", "status"]),

  rooms: defineTable({
    code: v.string(),
    title: v.string(),
    game: v.string(),
    description: v.optional(v.string()),
    bannerUrl: v.optional(v.string()),
    ownerId: v.id("users"),
    editorIds: v.array(v.id("users")),
    format: v.union(
      v.literal("single_elimination"),
      v.literal("double_elimination"),
      v.literal("round_robin")
    ),
    bracketSize: v.number(),
    status: v.union(
      v.literal("draft"),
      v.literal("live"),
      v.literal("completed")
    ),
    isPublic: v.boolean(),
    maxParticipants: v.number(),
    participants: v.array(v.string()),
    tokenId: v.optional(v.id("tokens")),
    champion: v.optional(v.string()),
    runnerUp: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_owner", ["ownerId"])
    .index("by_public_status", ["isPublic", "status"]),

  matches: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    position: v.number(),
    bracketSide: v.union(
      v.literal("upper"),
      v.literal("lower"),
      v.literal("grand_final")
    ),
    playerA: v.optional(v.string()),
    playerB: v.optional(v.string()),
    scoreA: v.number(),
    scoreB: v.number(),
    eliminatedSlot: v.optional(v.union(v.literal("A"), v.literal("B"))),
    winner: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("live"),
      v.literal("completed")
    ),
    nextMatchId: v.optional(v.id("matches")),
    nextSlot: v.optional(v.union(v.literal("A"), v.literal("B"))),
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  })
    .index("by_room", ["roomId"])
    .index("by_room_round", ["roomId", "round"]),

  tickets: defineTable({
    ticketCode: v.string(),
    userId: v.optional(v.id("users")),
    guestName: v.optional(v.string()),
    guestIdentifier: v.optional(v.string()),
    guestPhone: v.optional(v.string()),
    assignedStaffId: v.optional(v.id("users")),
    category: v.union(
      v.literal("token_order"),
      v.literal("reset_password"),
      v.literal("support")
    ),
    subject: v.string(),
    relatedOrderId: v.optional(v.id("tokenOrders")),
    disappearingDays: v.optional(v.number()),
    status: v.union(
      v.literal("open"),
      v.literal("in_progress"),
      v.literal("resolved"),
      v.literal("closed")
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_ticketCode", ["ticketCode"])
    .index("by_user", ["userId"])
    .index("by_status", ["status"]),

  ticketMessages: defineTable({
    ticketId: v.id("tickets"),
    senderId: v.optional(v.id("users")),
    senderName: v.string(),
    senderRole: v.union(
      v.literal("admin"),
      v.literal("staff"),
      v.literal("user"),
      v.literal("system")
    ),
    body: v.string(),
    messageType: v.union(
      v.literal("text"),
      v.literal("system"),
      v.literal("token_grant"),
      v.literal("password_reset"),
      v.literal("payment_proof")
    ),
    attachmentUrl: v.optional(v.string()),
    attachmentStorageId: v.optional(v.id("_storage")),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_ticket", ["ticketId"])
    .index("by_expiresAt", ["expiresAt"]),

  notifications: defineTable({
    userId: v.id("users"),
    type: v.union(
      v.literal("token_order"),
      v.literal("token_approved"),
      v.literal("token_rejected"),
      v.literal("ticket_new"),
      v.literal("ticket_reply"),
      v.literal("new_room_from_followed"),
      v.literal("new_follower"),
      v.literal("direct_message"),
      v.literal("system")
    ),
    title: v.string(),
    message: v.string(),
    linkUrl: v.string(),
    isRead: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_read", ["userId", "isRead"]),

  follows: defineTable({
    followerId: v.id("users"),
    followingId: v.id("users"),
    notifyOnNewRoom: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_follower", ["followerId"])
    .index("by_following", ["followingId"])
    .index("by_pair", ["followerId", "followingId"]),

  conversations: defineTable({
    participantA: v.id("users"),
    participantB: v.id("users"),
    pairKey: v.string(),
    disappearingDays: v.optional(v.number()),
    lastMessage: v.optional(v.string()),
    lastMessageAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_pairKey", ["pairKey"])
    .index("by_participantA", ["participantA"])
    .index("by_participantB", ["participantB"]),

  directMessages: defineTable({
    conversationId: v.id("conversations"),
    senderId: v.id("users"),
    body: v.string(),
    isRead: v.boolean(),
    expiresAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_expiresAt", ["expiresAt"]),

  donations: defineTable({
    userId: v.optional(v.id("users")),
    donorName: v.string(),
    amount: v.number(),
    message: v.optional(v.string()),
    method: v.literal("qris"),
    purpose: v.union(v.literal("support"), v.literal("pro_upgrade")),
    proofUrl: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("verified"),
      v.literal("rejected")
    ),
    createdAt: v.number(),
    verifiedAt: v.optional(v.number()),
    verifiedBy: v.optional(v.id("users")),
  })
    .index("by_status", ["status"])
    .index("by_user", ["userId"]),


  posts: defineTable({
    authorId: v.id("users"),
    caption: v.string(),
    imageUrl: v.optional(v.string()),
    imageStorageId: v.optional(v.id("_storage")),
    linkedRoomId: v.optional(v.id("rooms")),
    usedTokenId: v.optional(v.id("tokens")),
    likeCount: v.number(),
    commentCount: v.number(),
    shareCount: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_author", ["authorId"])
    .index("by_createdAt", ["createdAt"]),

  postLikes: defineTable({
    postId: v.id("posts"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_post", ["postId"])
    .index("by_post_user", ["postId", "userId"]),

  postShares: defineTable({
    postId: v.id("posts"),
    userId: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_post", ["postId"])
    .index("by_post_user", ["postId", "userId"]),

  postComments: defineTable({
    postId: v.id("posts"),
    authorId: v.id("users"),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_post", ["postId"]),

  promoCodes: defineTable({
    code: v.string(),
    discountType: v.union(v.literal("percent"), v.literal("fixed")),
    discountValue: v.number(),
    minQty: v.optional(v.number()),
    maxUses: v.optional(v.number()),
    usedCount: v.number(),
    expiresAt: v.optional(v.number()),
    isActive: v.boolean(),
    createdBy: v.id("users"),
    createdAt: v.number(),
  }).index("by_code", ["code"]),

  auditLogs: defineTable({
    actorId: v.id("users"),
    actorUsername: v.string(),
    action: v.string(),
    targetType: v.string(),
    targetId: v.string(),
    detail: v.string(),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),
});
