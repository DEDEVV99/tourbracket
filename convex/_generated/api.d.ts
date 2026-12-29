/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as authCallbacks from "../authCallbacks.js";
import type * as crons from "../crons.js";
import type * as donations from "../donations.js";
import type * as files from "../files.js";
import type * as internalCleanup from "../internalCleanup.js";
import type * as lib_authz from "../lib/authz.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_imageUrl from "../lib/imageUrl.js";
import type * as matches from "../matches.js";
import type * as notifications from "../notifications.js";
import type * as posts from "../posts.js";
import type * as rooms from "../rooms.js";
import type * as social from "../social.js";
import type * as tickets from "../tickets.js";
import type * as tokens from "../tokens.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  authCallbacks: typeof authCallbacks;
  crons: typeof crons;
  donations: typeof donations;
  files: typeof files;
  internalCleanup: typeof internalCleanup;
  "lib/authz": typeof lib_authz;
  "lib/crypto": typeof lib_crypto;
  "lib/imageUrl": typeof lib_imageUrl;
  matches: typeof matches;
  notifications: typeof notifications;
  posts: typeof posts;
  rooms: typeof rooms;
  social: typeof social;
  tickets: typeof tickets;
  tokens: typeof tokens;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
