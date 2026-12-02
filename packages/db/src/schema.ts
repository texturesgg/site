import { relations } from "drizzle-orm";
import { CODE_MOD_KINDS, CODE_MOD_WITHDRAW_MODES, MOD_SAFETY_STATUSES } from "@vgskins/shared";
import type { SlippiCodeDecl, SupportLink } from "@vgskins/shared";
import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// ============================================================================
// Auth tables (better-auth compatible)
// ============================================================================

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull().unique(),
    email: text("email").unique().notNull(),
    emailVerified: integer("email_verified", { mode: "boolean" }).default(false).notNull(),
    image: text("image"),
    role: text("role", { enum: ["user", "moderator", "admin"] })
      .default("user")
      .notNull(),
    // Admin plugin fields (ban support)
    banned: integer("banned", { mode: "boolean" }).default(false),
    banReason: text("ban_reason"),
    banExpires: integer("ban_expires", { mode: "timestamp_ms" }),
    // Two-factor sign-in (better-auth's twoFactor plugin): moderators and admins
    // need it, and a session verified with it, to act (lib/auth.ts)
    twoFactorEnabled: integer("two_factor_enabled", { mode: "boolean" }).default(false),
    // Creator profile fields
    bio: text("bio"),
    pronouns: text("pronouns"),
    showDiscord: integer("show_discord", { mode: "boolean" }).default(false),
    showTwitter: integer("show_twitter", { mode: "boolean" }).default(false),
    showGithub: integer("show_github", { mode: "boolean" }).default(false),
    twitterHandle: text("twitter_handle"),
    githubUsername: text("github_username"),
    websiteUrl: text("website_url"),
    // Where the profile links for support, as set in profile settings
    // (`SupportLink` in @vgskins/shared). Null for none.
    supportLinks: text("support_links", { mode: "json" }).$type<SupportLink[]>(),
    // Onboarding
    onboardingCompleted: integer("onboarding_completed", { mode: "boolean" })
      .default(false)
      .notNull(),
    // A code mod author whose pushes skip the cap on builds before review
    // (codeModCheckRuns). Admins skip it without the flag.
    trusted: integer("trusted", { mode: "boolean" }).default(false).notNull(),
    // Import tracking
    // null = native, "ssbmtextures" = imported, "preview-sync" = copied into preview
    source: text("source"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("user_created_at_idx").on(table.createdAt)]
);

export const accounts = sqliteTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    idToken: text("id_token"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("provider_account_idx").on(table.providerId, table.accountId),
    index("account_user_idx").on(table.userId),
  ]
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    // When this session last proved the second factor (a TOTP or backup code);
    // null for one that never did, like a Discord or `tgg login` session
    twoFactorAt: integer("two_factor_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("session_user_idx").on(table.userId)]
);

export const verifications = sqliteTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

// A user's authenticator secret and backup codes (better-auth's twoFactor
// plugin), both encrypted with the auth secret
export const twoFactors = sqliteTable(
  "two_factors",
  {
    id: text("id").primaryKey(),
    secret: text("secret").notNull(),
    backupCodes: text("backup_codes").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    verified: integer("verified", { mode: "boolean" }).default(true),
    failedVerificationCount: integer("failed_verification_count").default(0),
    lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("two_factor_secret_idx").on(table.secret),
    index("two_factor_user_idx").on(table.userId),
  ]
);

// A pending sign-in from the `tgg` command line (better-auth's device
// authorization). Approving it on the site turns it into a session.
export const deviceCodes = sqliteTable(
  "device_codes",
  {
    id: text("id").primaryKey(),
    deviceCode: text("device_code").notNull().unique(),
    userCode: text("user_code").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    status: text("status").notNull(),
    lastPolledAt: integer("last_polled_at", { mode: "timestamp_ms" }),
    pollingInterval: integer("polling_interval"),
    clientId: text("client_id"),
    scope: text("scope"),
  },
  (table) => [index("device_code_user_code_idx").on(table.userCode)]
);

// ============================================================================
// Game tables
// ============================================================================

export const games = sqliteTable("games", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  shortName: text("short_name").notNull(),
  platform: text("platform"),
  iconKey: text("icon_key"),
  bannerKey: text("banner_key"),
  config: text("config", { mode: "json" }).$type<{
    modelPaths?: Record<string, string>;
    textureFormats?: string[];
    fileValidation?: {
      maxSize?: number;
      allowedExtensions?: string[];
    };
  }>(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const targets = sqliteTable(
  "targets",
  {
    id: text("id").primaryKey(),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    category: text("category", { enum: ["character", "stage", "ui", "audio"] }).notNull(),
    iconKey: text("icon_key"),
    modelKey: text("model_key"),
    nativeHsdAnimationKey: text("native_hsd_animation_key"),
    // Melee character file code, e.g. "Fx" in PlFxNr.dat. Null for non-characters.
    fileCode: text("file_code"),
    sortOrder: integer("sort_order").default(0),
  },
  (table) => [
    uniqueIndex("target_game_slug_idx").on(table.gameId, table.slug),
    index("target_game_idx").on(table.gameId),
  ]
);

// Color slots / costume slots per target (e.g. Fox -> Neutral, Red, Blue, Green)
export const targetSlots = sqliteTable(
  "target_slots",
  {
    id: text("id").primaryKey(),
    targetId: text("target_id")
      .notNull()
      .references(() => targets.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // e.g. "Neutral", "Red", "Blue", "Green"
    // Melee costume file code, e.g. "La" in PlFxLa.dat. Null when the slot has no
    // file of its own (stages, Mr. Game & Watch colors).
    fileCode: text("file_code"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    uniqueIndex("target_slot_name_idx").on(table.targetId, table.name),
    uniqueIndex("target_slot_order_idx").on(table.targetId, table.sortOrder),
    index("target_slot_target_idx").on(table.targetId),
  ]
);

// ============================================================================
// Pack & Mod tables
// ============================================================================

// A pack is the primary unit of content. Every upload creates a pack,
// even single-file uploads (a pack with 1 mod). Metadata, engagement,
// and moderation all live at the pack level.
export const packs = sqliteTable(
  "packs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    targetId: text("target_id")
      .notNull()
      .references(() => targets.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    thumbnailKey: text("thumbnail_key"),
    status: text("status", {
      enum: ["processing", "pending", "approved", "rejected", "corrupted"],
    })
      .default("processing")
      .notNull(),
    expectedModCount: integer("expected_mod_count").default(0).notNull(),
    imageProcessingStatus: text("image_processing_status", {
      enum: ["pending", "processing", "succeeded", "failed", "skipped"],
    })
      .default("skipped")
      .notNull(),
    imageProcessingError: text("image_processing_error"),
    downloadCount: integer("download_count").default(0).notNull(),
    // Import tracking
    source: text("source"), // null = native, "ssbmtextures" = imported
    sourceId: text("source_id"), // original WP post ID for deduplication
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    uniqueIndex("pack_game_slug_idx").on(table.gameId, table.slug),
    index("pack_user_idx").on(table.userId),
    index("pack_target_idx").on(table.targetId),
    // Every public list filters on status and deleted_at and sorts by publish time.
    index("pack_status_published_idx").on(table.status, table.deletedAt, table.publishedAt),
    index("pack_created_at_idx").on(table.createdAt),
  ]
);

// A mod is a single file within a pack. It represents one downloadable
// file mapped to a specific slot (costume color, stage variant, etc.).
export const mods = sqliteTable(
  "mods",
  {
    id: text("id").primaryKey(),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    slotId: text("slot_id")
      .notNull()
      .references(() => targetSlots.id, { onDelete: "cascade" }),
    fileKey: text("file_key").notNull(), // R2 storage key
    fileName: text("file_name").notNull(), // Original filename for downloads
    label: text("label"), // Optional display label (e.g. "Optional - Red Aura")
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    processingStatus: text("processing_status", {
      enum: ["queued", "processing", "succeeded", "failed"],
    })
      .default("succeeded")
      .notNull(),
    processingError: text("processing_error"),
    processedAt: integer("processed_at", { mode: "timestamp_ms" }),
    // Clean-room MEP-1 cosmetic-safety classification set by packages/queue.
    safetyStatus: text("safety_status", { enum: MOD_SAFETY_STATUSES }),
    safetyReason: text("safety_reason"),
    safetyPath: text("safety_path"),
  },
  (table) => [index("mod_pack_idx").on(table.packId), index("mod_slot_idx").on(table.slotId)]
);

export const packImages = sqliteTable(
  "pack_images",
  {
    id: text("id").primaryKey(),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    imageKey: text("image_key").notNull(),
    sortOrder: integer("sort_order").default(0),
  },
  (table) => [index("pack_images_pack_idx").on(table.packId)]
);

// ============================================================================
// Tag tables
// ============================================================================

export const tags = sqliteTable("tags", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
});

export const packTags = sqliteTable(
  "pack_tags",
  {
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [uniqueIndex("pack_tag_idx").on(table.packId, table.tagId)]
);

// ============================================================================
// Collections
// ============================================================================

// Collections are user-curated groupings of packs
export const collections = sqliteTable(
  "collections",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    slug: text("slug").notNull(),
    description: text("description"),
    thumbnailKey: text("thumbnail_key"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("collection_user_slug_idx").on(table.userId, table.slug),
    index("collection_user_idx").on(table.userId),
  ]
);

export const collectionItems = sqliteTable(
  "collection_items",
  {
    id: text("id").primaryKey(),
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").default(0),
    addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("collection_item_unique_idx").on(table.collectionId, table.packId),
    index("collection_item_collection_idx").on(table.collectionId),
  ]
);

// ============================================================================
// Engagement tables
// ============================================================================

export const votes = sqliteTable(
  "votes",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    source: text("source"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    uniqueIndex("vote_user_pack_idx").on(table.userId, table.packId),
    index("vote_pack_idx").on(table.packId),
    index("vote_created_at_idx").on(table.createdAt),
  ]
);

export const favorites = sqliteTable(
  "favorites",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [uniqueIndex("favorite_user_pack_idx").on(table.userId, table.packId)]
);

export const downloads = sqliteTable(
  "downloads",
  {
    id: text("id").primaryKey(),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id),
    downloadedAt: integer("downloaded_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("download_pack_idx").on(table.packId),
    index("downloaded_at_idx").on(table.downloadedAt),
    index("download_at_pack_idx").on(table.downloadedAt, table.packId),
  ]
);

export const comments = sqliteTable(
  "comments",
  {
    id: text("id").primaryKey(),
    packId: text("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // A reply's thread goes with the comment it answers.
    parentId: text("parent_id").references((): AnySQLiteColumn => comments.id, {
      onDelete: "cascade",
    }),
    body: text("body").notNull(),
    // Import tracking
    source: text("source"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("comments_pack_idx").on(table.packId),
    index("comments_user_idx").on(table.userId),
    index("comments_parent_idx").on(table.parentId),
    index("comments_created_at_idx").on(table.createdAt),
  ]
);

// ============================================================================
// Reports
// ============================================================================

export const reports = sqliteTable(
  "reports",
  {
    id: text("id").primaryKey(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Polymorphic target: "pack" or "comment"
    targetType: text("target_type", { enum: ["pack", "comment"] }).notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason", {
      enum: ["inappropriate", "stolen", "spam", "broken", "other"],
    }).notNull(),
    details: text("details"), // optional free-text
    status: text("status", { enum: ["pending", "resolved", "dismissed"] })
      .default("pending")
      .notNull(),
    resolvedBy: text("resolved_by").references(() => users.id, { onDelete: "set null" }),
    resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("report_status_idx").on(table.status),
    index("report_target_idx").on(table.targetType, table.targetId),
    index("report_reporter_idx").on(table.reporterId),
  ]
);

// ============================================================================
// Code mod tables
// ============================================================================

// A code mod: a mod for tgg-melee, the Melee port with the mod runtime built in
// (tgg-melee/0). Its source lives in the Artifacts repo `mod-<id>`; versions
// are its releases.
export const codeMods = sqliteTable(
  "code_mods",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    // The manifest `id`, which names the installed folder: lowercase letters,
    // digits, `.`, `-`, `_`. Unique across the registry.
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    // Where releases come from: a public GitHub repo the sync worker mirrors, or
    // pushes straight to the Artifacts repo.
    sourceKind: text("source_kind", { enum: ["github", "push"] }).notNull(),
    sourceUrl: text("source_url"),
    // Who the store says publishes it: this name when an admin sets one (such
    // as "textures.gg" for first-party mods), the author's name otherwise.
    // `official` marks a mod admins vouch for; stores list those first.
    publisherName: text("publisher_name"),
    official: integer("official", { mode: "boolean" }).default(false).notNull(),
    downloadCount: integer("download_count").default(0).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("code_mod_user_idx").on(table.userId),
    index("code_mod_game_idx").on(table.gameId),
  ]
);

// One version of a code mod: a tag on its Artifacts repo, built once per game
// layout. Review covers the source at `commitSha`, so a later build of the same
// release for a new layout needs no new review.
export const codeModReleases = sqliteTable(
  "code_mod_releases",
  {
    id: text("id").primaryKey(),
    codeModId: text("code_mod_id")
      .notNull()
      .references(() => codeMods.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    tag: text("tag").notNull(),
    commitSha: text("commit_sha").notNull(),
    license: text("license"),
    status: text("status", {
      enum: ["processing", "pending", "approved", "rejected", "failed", "withdrawn"],
    })
      .default("processing")
      .notNull(),
    // Why a failed release failed, such as a tag that doesn't match the
    // manifest's version or no build succeeding.
    error: text("error"),
    reviewedBy: text("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
    // Why a moderator rejected it, shown to the mod's owner and moderators.
    rejectionReason: text("rejection_reason"),
    // A withdrawn release (pulled after approval): why, which players see
    // when tgg acts on an installed copy, and what tgg does with that copy
    // ("off" turns it off, "warn" leaves it on and says why). Kept when the
    // release is restored, as the record of the last withdrawal.
    withdrawReason: text("withdraw_reason"),
    withdrawMode: text("withdraw_mode", { enum: CODE_MOD_WITHDRAW_MODES }),
    withdrawnBy: text("withdrawn_by").references(() => users.id, { onDelete: "set null" }),
    withdrawnAt: integer("withdrawn_at", { mode: "timestamp_ms" }),
    // Its class, else null: "display" when a moderator's review says it only
    // changes what a player sees, which the builder writes into each package
    // (`tgg mod build --class display`) so netplay leaves it out; "offline"
    // when its manifest says so (its maker may), which tgg keeps in the
    // package and the game turns off for netplay.
    class: text("class", { enum: ["display", "offline"] }),
    // What the release ships, from its source when it is checked: "script"
    // (Luau under scripts/, one package for every platform and layout, its
    // class from its scripts), "native" (C, built per layout) or "content"
    // (files and assets alone). Null until then.
    kind: text("kind", { enum: CODE_MOD_KINDS }),
    // The store listing, read from the source at `commitSha` when the release
    // is recorded, so review covers it: the README (markdown), this version's
    // CHANGELOG.md section, and the manifest's `tags` and `homepage`. Its
    // images are codeModReleaseImages. `listedAt` is when it was read; null
    // for a release recorded before listings were.
    readme: text("readme"),
    changelog: text("changelog"),
    tags: text("tags", { mode: "json" }).$type<string[]>(),
    homepage: text("homepage"),
    // The Slippi gecko codes the manifest says the release reproduces
    // (`slippi`: [{code, name, versions, unless}]), read with the listing; the
    // registry's Slippi mapping is built from each mod's approved releases'.
    // Null for a release whose listing wasn't read.
    slippi: text("slippi", { mode: "json" }).$type<SlippiCodeDecl[]>(),
    listedAt: integer("listed_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    uniqueIndex("code_mod_release_version_idx").on(table.codeModId, table.version),
    index("code_mod_release_status_idx").on(table.status, table.publishedAt),
    index("code_mod_release_created_at_idx").on(table.createdAt),
  ]
);

// A game layout a tgg-melee release exposes to mods (its SDK's `game_abi`). A
// mod library loads only into a build with the same layout id, so the pipeline
// builds each release once per active layout, against that layout's game SDK
// in the builder image. A retired layout gets no new builds, but its
// packages stay downloadable for players who haven't updated their port.
export const codeModLayouts = sqliteTable("code_mod_layouts", {
  // 16 hex digits, as the port executable's `tgg_port` section reports it.
  id: text("id").primaryKey(),
  api: text("api").notNull(), // e.g. "tgg-melee/0"
  // The mod API `major.minor` the port offers, e.g. "1.2", from the SDK's
  // tgg-game-sdk.json. Null for a layout synced before it was recorded: such
  // a layout gets only the packages built for it.
  apiVersion: text("api_version"),
  port: text("port").notNull(), // the port's name, "tgg-melee"
  target: text("target").notNull(), // the target triple, e.g. "x86_64-linux-gnu"
  portVersion: text("port_version").notNull(), // the tgg-melee release the SDK came from
  active: integer("active", { mode: "boolean" }).default(true).notNull(),
  // Who builds mods for it: the builder image (`image`, Linux and Windows,
  // which it cross-compiles), a machine of the target's own system that
  // fetches approved releases and uploads their packages (`external`: macOS,
  // which needs Apple's linker and SDK), or nobody (`none`). Every layout is
  // known to the catalog, which serves it the packages without a library.
  builder: text("builder", { enum: ["image", "external", "none"] })
    .default("image")
    .notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

// A release built for one layout, or for every layout when the package has no
// library: the package players of that layout install.
export const codeModBuilds = sqliteTable(
  "code_mod_builds",
  {
    id: text("id").primaryKey(),
    releaseId: text("release_id")
      .notNull()
      .references(() => codeModReleases.id, { onDelete: "cascade" }),
    // Null for a package without a library (files and assets only), which
    // is built once and serves every layout.
    layoutId: text("layout_id").references(() => codeModLayouts.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["queued", "building", "succeeded", "failed"] })
      .default("queued")
      .notNull(),
    // The build Workflow instance, or the external builder's run (a CI run URL).
    runId: text("run_id"),
    // The builder image this build ran in, pinned by digest, or what an
    // external builder says it built with (its system, compiler and tgg).
    image: text("image"),
    // The package zip in R2, keyed by its SHA-256, which identifies the build.
    packageKey: text("package_key"),
    packageSha256: text("package_sha256"),
    packageSize: integer("package_size"),
    // The packed manifest as read back from the package, including the hook
    // lists the packer took from the library.
    manifest: text("manifest", { mode: "json" }).$type<Record<string, unknown>>(),
    // The manifest's hooks under their canonical names (`name` for an exported
    // function, `file.c:name` for a static), checked against the layout's
    // symbols. Conflicts compare these, as the runtime does.
    canonicalHooks: text("canonical_hooks", { mode: "json" }).$type<{
      before?: string[];
      after?: string[];
      replaces?: string[];
    }>(),
    // What the package counts as for netplay, as `tgg mod build` infers it:
    // `code` (it has a library) and `files` (it ships a disc file that can
    // affect play) count; `costumes` (its only such files are fighter
    // costumes) counts unless the game finds its costumes change only looks;
    // `data` (menu and trophy files, assets) is free, and so are `display` and
    // `offline` (the package's class). A mod a counted mod depends on counts
    // too, which depends on the player's mods, not this package.
    netplay: text("netplay", {
      enum: ["code", "files", "costumes", "data", "display", "offline"],
    }),
    logKey: text("log_key"), // the compiler log in R2
    signature: text("signature"),
    error: text("error"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    uniqueIndex("code_mod_build_release_layout_idx").on(table.releaseId, table.layoutId),
    index("code_mod_build_layout_idx").on(table.layoutId, table.status),
    index("code_mod_build_created_at_idx").on(table.createdAt),
  ]
);

// One counted first-install of a code mod package (GET /api/registry/packages/:file?for=install).
// Mirrors `downloads` for texture packs so period install charts, top-mod rankings,
// and platform/layout share can be queried alongside the running `code_mods.download_count`.
export const codeModInstalls = sqliteTable(
  "code_mod_installs",
  {
    id: text("id").primaryKey(),
    codeModId: text("code_mod_id")
      .notNull()
      .references(() => codeMods.id, { onDelete: "cascade" }),
    releaseId: text("release_id")
      .notNull()
      .references(() => codeModReleases.id, { onDelete: "cascade" }),
    // Null for layout-independent packages (Luau scripts / content-only).
    layoutId: text("layout_id").references(() => codeModLayouts.id, { onDelete: "set null" }),
    installedAt: integer("installed_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("code_mod_install_mod_idx").on(table.codeModId),
    index("code_mod_install_installed_at_idx").on(table.installedAt, table.codeModId),
  ]
);

// One build run a push (or an admin's rebuild) started for a release before
// review: its check build on the newest port's Linux layout. Each author gets
// at most CHECK_RUN_LIMIT of these in a rolling day unless trusted or an
// admin, whatever became of the releases. Runs are never deleted with a
// release's status change, so failed and rejected releases still count.
export const codeModCheckRuns = sqliteTable(
  "code_mod_check_runs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    releaseId: text("release_id")
      .notNull()
      .references(() => codeModReleases.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("code_mod_check_run_user_idx").on(table.userId, table.createdAt)]
);

// A mod a release needs, from its manifest's `depends`: the mod's id (its
// `codeMods.slug`) and the version range it accepts. A release is only
// recorded when every mod it names is in the registry.
export const codeModReleaseDependencies = sqliteTable(
  "code_mod_release_dependencies",
  {
    releaseId: text("release_id")
      .notNull()
      .references(() => codeModReleases.id, { onDelete: "cascade" }),
    dependency: text("dependency").notNull(),
    range: text("range").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.releaseId, table.dependency] }),
    index("code_mod_release_dependency_idx").on(table.dependency),
  ]
);

// An image a release's listing shows, from its manifest's `icon` and
// `screenshots` (PNGs under assets/): stored in R2 by SHA-256
// (`code-mods/images/<sha256>.png`) and served at
// /api/registry/images/<sha256>.png while an approved release names it.
export const codeModReleaseImages = sqliteTable(
  "code_mod_release_images",
  {
    releaseId: text("release_id")
      .notNull()
      .references(() => codeModReleases.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["icon", "screenshot"] }).notNull(),
    // The screenshot's place in the manifest's list; 0 for the icon.
    position: integer("position").notNull(),
    sha256: text("sha256").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.releaseId, table.kind, table.position] }),
    index("code_mod_release_image_sha256_idx").on(table.sha256),
  ]
);

// A set: a named, curated list of code mods a player installs with one
// button ("Competitive", "Replays"), edited by admins and served at
// /api/registry/sets. Its version goes up whenever its list or a range
// changes, so installers can tell an installed set is out of date.
export const codeModSets = sqliteTable("code_mod_sets", {
  // The set's id, such as `competitive`: lowercase letters, digits, `-`, `_`.
  name: text("name").primaryKey(),
  title: text("title").notNull(),
  description: text("description").default("").notNull(),
  version: integer("version").notNull(),
  // Whether matchmaking lists it as a standing queue (Competitive), shown
  // even when nobody is searching in it.
  queue: integer("queue", { mode: "boolean" }).default(false).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

// A mod in a set: its id (`codeMods.slug`) and the releases the set takes, as
// a range in the game's `depends` syntax (1.2.3, 1.2, ^1.2, ~1.2, >=1.2, *).
export const codeModSetMods = sqliteTable(
  "code_mod_set_mods",
  {
    setName: text("set_name")
      .notNull()
      .references(() => codeModSets.name, { onDelete: "cascade" }),
    mod: text("mod").notNull(),
    range: text("range").notNull(),
    // Left out: the mod doesn't load even when a set this one builds on lists it.
    leftOut: integer("left_out", { mode: "boolean" }).default(false).notNull(),
    // The order an admin listed the mods in.
    position: integer("position").notNull(),
  },
  (table) => [primaryKey({ columns: [table.setName, table.mod] })]
);

// ============================================================================
// Mod competitions (packages/shared/src/competition.ts has the rules)
// ============================================================================

// The X handle X itself reported for an X account, recorded whenever someone
// signs in with X or links it (lib/auth.ts), so an audit can show a handle
// the account holder didn't type.
export const xHandles = sqliteTable("x_handles", {
  // The X user id: accounts.accountId for provider "twitter".
  accountId: text("account_id").primaryKey(),
  handle: text("handle").notNull(),
  seenAt: integer("seen_at", { mode: "timestamp_ms" }).notNull(),
});

// A mod its owner entered in a competition. `finalVotes` is its count when the
// winners were announced, kept after the votes themselves are deleted.
export const competitionEntries = sqliteTable(
  "competition_entries",
  {
    competition: text("competition").notNull(),
    codeModId: text("code_mod_id")
      .notNull()
      .references(() => codeMods.id, { onDelete: "cascade" }),
    enteredBy: text("entered_by").references(() => users.id, { onDelete: "set null" }),
    enteredAt: integer("entered_at", { mode: "timestamp_ms" }).notNull(),
    /** The post on X that shares it; an entry without one isn't listed. */
    postUrl: text("post_url"),
    finalVotes: integer("final_votes"),
  },
  (table) => [primaryKey({ columns: [table.competition, table.codeModId] })]
);

// One account's vote for one entry. The account's age, sign-in methods,
// linked X account, a salted hash of the IP and the country are copied at
// the time of the vote, for an admin's audit. A voided vote stays on record
// and stops counting. Deleted 90 days after the winners are announced.
export const competitionVotes = sqliteTable(
  "competition_votes",
  {
    id: text("id").primaryKey(),
    competition: text("competition").notNull(),
    codeModId: text("code_mod_id")
      .notNull()
      .references(() => codeMods.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Cast with one of the extra votes from following.
    bonus: integer("bonus", { mode: "boolean" }).notNull(),
    accountCreatedAt: integer("account_created_at", { mode: "timestamp_ms" }).notNull(),
    signInMethods: text("sign_in_methods", { mode: "json" }).$type<string[]>().notNull(),
    xAccountId: text("x_account_id"),
    ipHash: text("ip_hash").notNull(),
    country: text("country"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    voidedAt: integer("voided_at", { mode: "timestamp_ms" }),
    voidedBy: text("voided_by").references(() => users.id, { onDelete: "set null" }),
    voidReason: text("void_reason"),
  },
  (table) => [
    uniqueIndex("competition_vote_idx").on(table.competition, table.userId, table.codeModId),
    index("competition_vote_mod_idx").on(table.competition, table.codeModId),
  ]
);

// An account's "I follow @texturesgg", which with a linked X account gives it
// the extra votes. Nothing is read from X about follows.
export const competitionFollowClaims = sqliteTable(
  "competition_follow_claims",
  {
    competition: text("competition").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    xAccountId: text("x_account_id").notNull(),
    claimedAt: integer("claimed_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.competition, table.userId] }),
    uniqueIndex("competition_follow_x_idx").on(table.competition, table.xAccountId),
  ]
);

// When a competition's winners were announced. Its votes and follow claims go
// 90 days later (the queue worker's hourly sweep).
export const competitionAnnouncements = sqliteTable("competition_announcements", {
  competition: text("competition").primaryKey(),
  announcedAt: integer("announced_at", { mode: "timestamp_ms" }).notNull(),
  announcedBy: text("announced_by").references(() => users.id, { onDelete: "set null" }),
});

// ============================================================================
// Relations
// ============================================================================

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  sessions: many(sessions),
  packs: many(packs),
  codeMods: many(codeMods),
  collections: many(collections),
  votes: many(votes),
  favorites: many(favorites),
  comments: many(comments),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, { fields: [accounts.userId], references: [users.id] }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const gamesRelations = relations(games, ({ many }) => ({
  targets: many(targets),
  packs: many(packs),
  codeMods: many(codeMods),
}));

export const targetsRelations = relations(targets, ({ one, many }) => ({
  game: one(games, { fields: [targets.gameId], references: [games.id] }),
  slots: many(targetSlots),
  packs: many(packs),
}));

export const targetSlotsRelations = relations(targetSlots, ({ one, many }) => ({
  target: one(targets, { fields: [targetSlots.targetId], references: [targets.id] }),
  mods: many(mods),
}));

export const packsRelations = relations(packs, ({ one, many }) => ({
  user: one(users, { fields: [packs.userId], references: [users.id] }),
  game: one(games, { fields: [packs.gameId], references: [games.id] }),
  target: one(targets, { fields: [packs.targetId], references: [targets.id] }),
  mods: many(mods),
  images: many(packImages),
  packTags: many(packTags),
  votes: many(votes),
  favorites: many(favorites),
  downloads: many(downloads),
  comments: many(comments),
}));

export const modsRelations = relations(mods, ({ one }) => ({
  pack: one(packs, { fields: [mods.packId], references: [packs.id] }),
  slot: one(targetSlots, { fields: [mods.slotId], references: [targetSlots.id] }),
}));

export const packImagesRelations = relations(packImages, ({ one }) => ({
  pack: one(packs, { fields: [packImages.packId], references: [packs.id] }),
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  packTags: many(packTags),
}));

export const packTagsRelations = relations(packTags, ({ one }) => ({
  pack: one(packs, { fields: [packTags.packId], references: [packs.id] }),
  tag: one(tags, { fields: [packTags.tagId], references: [tags.id] }),
}));

export const collectionsRelations = relations(collections, ({ one, many }) => ({
  user: one(users, { fields: [collections.userId], references: [users.id] }),
  items: many(collectionItems),
}));

export const collectionItemsRelations = relations(collectionItems, ({ one }) => ({
  collection: one(collections, {
    fields: [collectionItems.collectionId],
    references: [collections.id],
  }),
  pack: one(packs, {
    fields: [collectionItems.packId],
    references: [packs.id],
  }),
}));

export const votesRelations = relations(votes, ({ one }) => ({
  user: one(users, { fields: [votes.userId], references: [users.id] }),
  pack: one(packs, { fields: [votes.packId], references: [packs.id] }),
}));

export const favoritesRelations = relations(favorites, ({ one }) => ({
  user: one(users, { fields: [favorites.userId], references: [users.id] }),
  pack: one(packs, { fields: [favorites.packId], references: [packs.id] }),
}));

export const downloadsRelations = relations(downloads, ({ one }) => ({
  pack: one(packs, { fields: [downloads.packId], references: [packs.id] }),
  user: one(users, { fields: [downloads.userId], references: [users.id] }),
}));

export const commentsRelations = relations(comments, ({ one }) => ({
  pack: one(packs, { fields: [comments.packId], references: [packs.id] }),
  user: one(users, { fields: [comments.userId], references: [users.id] }),
  parent: one(comments, { fields: [comments.parentId], references: [comments.id] }),
}));

export const reportsRelations = relations(reports, ({ one }) => ({
  reporter: one(users, { fields: [reports.reporterId], references: [users.id] }),
  resolver: one(users, { fields: [reports.resolvedBy], references: [users.id] }),
}));

export const codeModsRelations = relations(codeMods, ({ one, many }) => ({
  user: one(users, { fields: [codeMods.userId], references: [users.id] }),
  game: one(games, { fields: [codeMods.gameId], references: [games.id] }),
  releases: many(codeModReleases),
  installs: many(codeModInstalls),
}));

export const codeModInstallsRelations = relations(codeModInstalls, ({ one }) => ({
  codeMod: one(codeMods, { fields: [codeModInstalls.codeModId], references: [codeMods.id] }),
  release: one(codeModReleases, {
    fields: [codeModInstalls.releaseId],
    references: [codeModReleases.id],
  }),
  layout: one(codeModLayouts, {
    fields: [codeModInstalls.layoutId],
    references: [codeModLayouts.id],
  }),
}));

export const codeModReleasesRelations = relations(codeModReleases, ({ one, many }) => ({
  codeMod: one(codeMods, { fields: [codeModReleases.codeModId], references: [codeMods.id] }),
  reviewer: one(users, { fields: [codeModReleases.reviewedBy], references: [users.id] }),
  builds: many(codeModBuilds),
  dependencies: many(codeModReleaseDependencies),
  images: many(codeModReleaseImages),
}));

export const codeModReleaseImagesRelations = relations(codeModReleaseImages, ({ one }) => ({
  release: one(codeModReleases, {
    fields: [codeModReleaseImages.releaseId],
    references: [codeModReleases.id],
  }),
}));

export const codeModReleaseDependenciesRelations = relations(
  codeModReleaseDependencies,
  ({ one }) => ({
    release: one(codeModReleases, {
      fields: [codeModReleaseDependencies.releaseId],
      references: [codeModReleases.id],
    }),
  })
);

export const codeModLayoutsRelations = relations(codeModLayouts, ({ many }) => ({
  builds: many(codeModBuilds),
}));

export const codeModBuildsRelations = relations(codeModBuilds, ({ one }) => ({
  release: one(codeModReleases, {
    fields: [codeModBuilds.releaseId],
    references: [codeModReleases.id],
  }),
  layout: one(codeModLayouts, {
    fields: [codeModBuilds.layoutId],
    references: [codeModLayouts.id],
  }),
}));
