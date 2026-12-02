import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import {
  codeModBuilds,
  codeModCheckRuns,
  codeModInstalls,
  codeModLayouts,
  codeModReleases,
  codeMods,
  comments,
  createDb,
  downloads,
  games,
  mods,
  packs,
  targets,
  targetSlots,
  users,
  votes,
} from "@vgskins/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { signIn } from "../test/session";
import type { HonoEnv } from "../types";
import adminRoutes from "./admin";
import registryRoutes from "./registry";

const db = createDb(env.DB);
const app = new Hono<HonoEnv>()
  .route("/api/admin", adminRoutes)
  .route("/api/registry", registryRoutes);

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-12-01T12:00:00.000Z");

async function call(path: string, cookie?: string) {
  const ctx = createExecutionContext();
  const response = await app.request(
    path,
    {
      headers: cookie ? { cookie } : undefined,
    },
    env,
    ctx
  );
  await waitOnExecutionContext(ctx);
  return response;
}

let adminCookie: string;
let modCookie: string;
let userCookie: string;
let flagsSpy: ReturnType<typeof vi.spyOn>;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  flagsSpy = vi.spyOn(env.FLAGS, "getBooleanValue").mockResolvedValue(true);

  adminCookie = await signIn(db, "analytics-admin", "admin");
  modCookie = await signIn(db, "analytics-mod", "moderator");
  userCookie = await signIn(db, "analytics-user", "user");

  // One native signup in previous 7d window, one imported account inside current window
  await db.insert(users).values([
    {
      id: "native-prev",
      name: "native-prev",
      email: "native-prev@example.com",
      emailVerified: true,
      role: "user",
      source: null,
      createdAt: new Date(NOW - 8 * DAY),
      updatedAt: new Date(NOW - 8 * DAY),
    },
    {
      id: "imported-current",
      name: "imported-current",
      email: "imported-current@example.com",
      emailVerified: false,
      role: "user",
      source: "ssbmtextures",
      createdAt: new Date(NOW - 2 * DAY),
      updatedAt: new Date(NOW - 2 * DAY),
    },
  ]);

  await db.insert(games).values({
    id: "melee",
    name: "Super Smash Bros. Melee",
    slug: "melee",
    shortName: "Melee",
    platform: "GameCube",
    createdAt: new Date(NOW - 60 * DAY),
    updatedAt: new Date(NOW - 60 * DAY),
  });
  await db.insert(targets).values({
    id: "melee-fox",
    gameId: "melee",
    name: "Fox",
    slug: "fox",
    category: "character",
    sortOrder: 1,
  });
  await db.insert(targetSlots).values({
    id: "melee-fox-neutral",
    targetId: "melee-fox",
    name: "Neutral",
    sortOrder: 0,
  });

  // Packs across statuses + one soft-deleted pack with downloads/votes/comments that must be ignored
  await db.insert(packs).values([
    {
      id: "pack-approved",
      userId: "analytics-user",
      gameId: "melee",
      targetId: "melee-fox",
      title: "Approved Fox",
      slug: "approved-fox",
      status: "approved",
      downloadCount: 25,
      createdAt: new Date(NOW - 3 * DAY),
      updatedAt: new Date(NOW - 3 * DAY),
      publishedAt: new Date(NOW - 3 * DAY),
    },
    {
      id: "pack-approved-idle",
      userId: "analytics-user",
      gameId: "melee",
      targetId: "melee-fox",
      title: "Idle Fox",
      slug: "idle-fox",
      status: "approved",
      downloadCount: 50,
      createdAt: new Date(NOW - 20 * DAY),
      updatedAt: new Date(NOW - 20 * DAY),
      publishedAt: new Date(NOW - 20 * DAY),
    },
    {
      id: "pack-pending",
      userId: "analytics-user",
      gameId: "melee",
      targetId: "melee-fox",
      title: "Pending Fox",
      slug: "pending-fox",
      status: "pending",
      downloadCount: 0,
      createdAt: new Date(NOW - 1 * DAY),
      updatedAt: new Date(NOW - 1 * DAY),
    },
    {
      id: "pack-stuck",
      userId: "analytics-user",
      gameId: "melee",
      targetId: "melee-fox",
      title: "Stuck Fox",
      slug: "stuck-fox",
      status: "processing",
      imageProcessingStatus: "failed",
      downloadCount: 0,
      createdAt: new Date(NOW - 3 * HOUR),
      updatedAt: new Date(NOW - 2 * HOUR),
    },
    {
      id: "pack-deleted",
      userId: "analytics-user",
      gameId: "melee",
      targetId: "melee-fox",
      title: "Deleted Fox",
      slug: "deleted-fox",
      status: "approved",
      downloadCount: 99,
      createdAt: new Date(NOW - 2 * DAY),
      updatedAt: new Date(NOW - 2 * DAY),
      publishedAt: new Date(NOW - 2 * DAY),
      deletedAt: new Date(NOW - 1 * DAY),
    },
  ]);

  await db.insert(mods).values({
    id: "mod-failed",
    packId: "pack-stuck",
    slotId: "melee-fox-neutral",
    fileKey: "packs/pack-stuck/bad.dat",
    fileName: "PlFxNr.dat",
    processingStatus: "failed",
    createdAt: new Date(NOW - 3 * HOUR),
  });

  // Downloads: 3 in current 7d on approved pack, 1 in previous 7d, 2 on deleted pack (must not count)
  await db.insert(downloads).values([
    { id: "dl-1", packId: "pack-approved", downloadedAt: new Date(NOW - 2 * DAY) },
    { id: "dl-2", packId: "pack-approved", downloadedAt: new Date(NOW - 2 * DAY + HOUR) },
    { id: "dl-3", packId: "pack-approved", downloadedAt: new Date(NOW - HOUR) },
    { id: "dl-prev", packId: "pack-approved-idle", downloadedAt: new Date(NOW - 9 * DAY) },
    { id: "dl-del-1", packId: "pack-deleted", downloadedAt: new Date(NOW - 2 * DAY) },
    { id: "dl-del-2", packId: "pack-deleted", downloadedAt: new Date(NOW - 1 * DAY) },
  ]);

  await db.insert(votes).values([
    { userId: "analytics-user", packId: "pack-approved", createdAt: new Date(NOW - 2 * DAY) },
    { userId: "analytics-mod", packId: "pack-approved-idle", createdAt: new Date(NOW - 9 * DAY) },
    { userId: "analytics-user", packId: "pack-deleted", createdAt: new Date(NOW - 1 * DAY) },
  ]);

  await db.insert(comments).values([
    {
      id: "cmt-1",
      packId: "pack-approved",
      userId: "analytics-user",
      body: "nice",
      createdAt: new Date(NOW - 1 * DAY),
      updatedAt: new Date(NOW - 1 * DAY),
    },
    {
      id: "cmt-del",
      packId: "pack-deleted",
      userId: "analytics-user",
      body: "deleted pack comment",
      createdAt: new Date(NOW - 1 * DAY),
      updatedAt: new Date(NOW - 1 * DAY),
    },
  ]);

  // Code mods, layouts, releases, builds, installs, check runs
  await db.insert(codeModLayouts).values([
    {
      id: "1111111111111111",
      api: "tgg-melee/0",
      apiVersion: "1.0",
      port: "tgg-melee",
      target: "x86_64-linux-gnu",
      portVersion: "0.1.0",
      active: true,
      builder: "image",
      createdAt: new Date(NOW - 30 * DAY),
    },
    {
      id: "2222222222222222",
      api: "tgg-melee/0",
      apiVersion: "1.0",
      port: "tgg-melee",
      target: "aarch64-apple-darwin",
      portVersion: "0.1.0",
      active: true,
      builder: "external",
      createdAt: new Date(NOW - 30 * DAY),
    },
  ]);

  await db.insert(codeMods).values([
    {
      id: "mod-ucf",
      userId: "analytics-admin",
      gameId: "melee",
      slug: "tgg.ucf",
      name: "UCF",
      sourceKind: "push",
      publisherName: "textures.gg",
      official: true,
      downloadCount: 10,
      createdAt: new Date(NOW - 5 * DAY),
      updatedAt: new Date(NOW - 5 * DAY),
    },
    {
      id: "mod-hud",
      userId: "analytics-user",
      gameId: "melee",
      slug: "maker.hud",
      name: "Custom HUD",
      sourceKind: "github",
      official: false,
      downloadCount: 3,
      createdAt: new Date(NOW - 2 * DAY),
      updatedAt: new Date(NOW - 2 * DAY),
    },
  ]);

  await db.insert(codeModReleases).values([
    {
      id: "rel-ucf-1",
      codeModId: "mod-ucf",
      version: "1.0.0",
      tag: "1.0.0",
      commitSha: "a".repeat(40),
      status: "approved",
      kind: "native",
      reviewedBy: "analytics-admin",
      reviewedAt: new Date(NOW - 4 * DAY + 2 * HOUR),
      createdAt: new Date(NOW - 4 * DAY),
      updatedAt: new Date(NOW - 4 * DAY + 2 * HOUR),
      publishedAt: new Date(NOW - 4 * DAY + 2 * HOUR),
    },
    {
      id: "rel-hud-1",
      codeModId: "mod-hud",
      version: "0.1.0",
      tag: "0.1.0",
      commitSha: "b".repeat(40),
      status: "approved",
      kind: "script",
      reviewedBy: "analytics-admin",
      reviewedAt: new Date(NOW - 2 * DAY + 6 * HOUR),
      createdAt: new Date(NOW - 2 * DAY),
      updatedAt: new Date(NOW - 2 * DAY + 6 * HOUR),
      publishedAt: new Date(NOW - 2 * DAY + 6 * HOUR),
    },
    {
      id: "rel-hud-2",
      codeModId: "mod-hud",
      version: "0.2.0",
      tag: "0.2.0",
      commitSha: "c".repeat(40),
      status: "pending",
      kind: "script",
      createdAt: new Date(NOW - 6 * HOUR),
      updatedAt: new Date(NOW - 6 * HOUR),
    },
  ]);

  const ucfSha = "a".repeat(64);
  await env.CODE_MODS.put(`code-mods/packages/${ucfSha}.zip`, "fake-zip-bytes");

  await db.insert(codeModBuilds).values([
    {
      id: "bld-ucf-linux",
      releaseId: "rel-ucf-1",
      layoutId: "1111111111111111",
      status: "succeeded",
      packageKey: `code-mods/packages/${ucfSha}.zip`,
      packageSha256: ucfSha,
      packageSize: 14,
      netplay: "code",
      createdAt: new Date(NOW - 4 * DAY),
      finishedAt: new Date(NOW - 4 * DAY + 45_000),
    },
    {
      id: "bld-ucf-mac",
      releaseId: "rel-ucf-1",
      layoutId: "2222222222222222",
      status: "failed",
      error: "clang exited with code 1",
      createdAt: new Date(NOW - 3 * DAY),
      finishedAt: new Date(NOW - 3 * DAY + 20_000),
    },
    {
      id: "bld-hud-universal",
      releaseId: "rel-hud-1",
      layoutId: null,
      status: "succeeded",
      netplay: "display",
      createdAt: new Date(NOW - 2 * DAY),
      finishedAt: new Date(NOW - 2 * DAY + 10_000),
    },
  ]);

  await db.insert(codeModInstalls).values([
    {
      id: "inst-1",
      codeModId: "mod-ucf",
      releaseId: "rel-ucf-1",
      layoutId: "1111111111111111",
      installedAt: new Date(NOW - 2 * DAY),
    },
    {
      id: "inst-2",
      codeModId: "mod-hud",
      releaseId: "rel-hud-1",
      layoutId: null,
      installedAt: new Date(NOW - 1 * DAY),
    },
    {
      id: "inst-prev",
      codeModId: "mod-ucf",
      releaseId: "rel-ucf-1",
      layoutId: "1111111111111111",
      installedAt: new Date(NOW - 9 * DAY),
    },
  ]);

  await db.insert(codeModCheckRuns).values({
    id: "chk-1",
    userId: "analytics-user",
    releaseId: "rel-hud-2",
    createdAt: new Date(NOW - 6 * HOUR),
  });
});

afterAll(() => {
  vi.useRealTimers();
  flagsSpy.mockRestore();
});

describe("admin analytics", () => {
  it("restricts /api/admin/analytics to admins", async () => {
    expect((await call("/api/admin/analytics")).status).toBe(401);
    expect((await call("/api/admin/analytics", userCookie)).status).toBe(403);
    expect((await call("/api/admin/analytics", modCookie)).status).toBe(403);
    expect((await call("/api/admin/analytics?days=7", adminCookie)).status).toBe(200);
  });

  it("excludes soft-deleted packs, separates approved from total packs, and filters imported signups", async () => {
    const res = await call("/api/admin/analytics?days=7", adminCookie);
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      days: number;
      elapsedDays: number;
      overview: {
        packDownloads: number;
        prevPackDownloads: number;
        allTimePackDownloads: number;
        approvedPacks: number;
        totalPacks: number;
        newApprovedPacks: number;
        newPacks: number;
        nativeUsers: number;
        importedUsers: number;
        newUsers: number;
        prevNewUsers: number;
        periodVotes: number;
        prevPeriodVotes: number;
        totalVotes: number;
        periodComments: number;
        totalComments: number;
      };
      packProcessingIssues: { failedMods: number; failedImages: number; stuckProcessing: number };
      topPacks: { id: string; periodDownloads: number }[];
      activity: { day: string; packDownloads: number; codeModInstalls: number; signups: number }[];
    };

    expect(data.days).toBe(7);
    // At 12:00 UTC, 6 full days + 0.5 today = 6.5 elapsed days
    expect(data.elapsedDays).toBeCloseTo(6.5, 4);

    // 3 downloads on pack-approved; 2 on pack-deleted excluded; 1 in prev window
    expect(data.overview.packDownloads).toBe(3);
    expect(data.overview.prevPackDownloads).toBe(1);
    // 25 + 50 (pack-deleted's 99 excluded)
    expect(data.overview.allTimePackDownloads).toBe(75);
    // 2 approved, 4 total non-deleted (approved x2, pending, processing)
    expect(data.overview.approvedPacks).toBe(2);
    expect(data.overview.totalPacks).toBe(4);
    expect(data.overview.newApprovedPacks).toBe(1);
    expect(data.overview.newPacks).toBe(3);

    // 3 signed-in test users created at NOW + 1 native-prev; imported-current excluded from newUsers
    expect(data.overview.nativeUsers).toBe(4);
    expect(data.overview.importedUsers).toBe(1);
    expect(data.overview.newUsers).toBe(3);
    expect(data.overview.prevNewUsers).toBe(1);

    // Votes and comments on deleted pack excluded
    expect(data.overview.periodVotes).toBe(1);
    expect(data.overview.prevPeriodVotes).toBe(1);
    expect(data.overview.totalVotes).toBe(2);
    expect(data.overview.periodComments).toBe(1);
    expect(data.overview.totalComments).toBe(1);

    expect(data.packProcessingIssues).toEqual({
      failedMods: 1,
      failedImages: 1,
      stuckProcessing: 1,
    });

    // Only pack-approved had downloads in the 7d window; pack-approved-idle (0 in period) is not padded in
    expect(data.topPacks.map((p) => [p.id, p.periodDownloads])).toEqual([["pack-approved", 3]]);
    expect(data.activity).toHaveLength(7);
    expect(data.activity.reduce((s, d) => s + d.packDownloads, 0)).toBe(3);
  });

  it("returns code-mod analytics when the flag is on and omits them when off", async () => {
    flagsSpy.mockResolvedValueOnce(false);
    const offRes = await call("/api/admin/analytics?days=7", adminCookie);
    const offData = (await offRes.json()) as { codeMods: unknown };
    expect(offData.codeMods).toBeNull();

    flagsSpy.mockResolvedValueOnce(true);
    const onRes = await call("/api/admin/analytics?days=7", adminCookie);
    const onData = (await onRes.json()) as {
      codeMods: {
        overview: {
          periodInstalls: number;
          prevPeriodInstalls: number;
          allTimeInstalls: number;
          totalMods: number;
          publishedMods: number;
          officialMods: number;
          communityMods: number;
          uniqueAuthors: number;
          pendingReleases: number;
          checkRunsInPeriod: number;
          medianReviewHours: number | null;
        };
        modKinds: { kind: string; count: number }[];
        netplayMix: { netplay: string; count: number }[];
        buildsByTarget: {
          target: string;
          succeeded: number;
          failed: number;
          medianSeconds: number | null;
        }[];
        installsByTarget: { target: string; installs: number }[];
        recentBuildFailures: { buildId: string; modSlug: string; error: string | null }[];
        topMods: { slug: string; periodInstalls: number; latestVersion: string | null }[];
      };
    };

    expect(onData.codeMods).not.toBeNull();
    expect(onData.codeMods.overview).toMatchObject({
      periodInstalls: 2,
      prevPeriodInstalls: 1,
      allTimeInstalls: 13,
      totalMods: 2,
      publishedMods: 2,
      officialMods: 1,
      communityMods: 1,
      uniqueAuthors: 2,
      pendingReleases: 1,
      checkRunsInPeriod: 1,
    });
    // Review durations were 2h and 6h -> median 4h
    expect(onData.codeMods.overview.medianReviewHours).toBeCloseTo(4, 2);

    expect(onData.codeMods.modKinds).toEqual(
      expect.arrayContaining([
        { kind: "native", count: 1 },
        { kind: "script", count: 1 },
      ])
    );
    expect(onData.codeMods.netplayMix).toEqual(
      expect.arrayContaining([
        { netplay: "code", count: 1 },
        { netplay: "display", count: 1 },
      ])
    );

    const linuxBuilds = onData.codeMods.buildsByTarget.find((b) => b.target === "x86_64-linux-gnu");
    expect(linuxBuilds).toMatchObject({ succeeded: 1, failed: 0 });
    expect(linuxBuilds?.medianSeconds).toBeCloseTo(45, 1);

    expect(onData.codeMods.recentBuildFailures).toHaveLength(1);
    expect(onData.codeMods.recentBuildFailures[0]).toMatchObject({
      buildId: "bld-ucf-mac",
      modSlug: "tgg.ucf",
      error: "clang exited with code 1",
    });

    expect(onData.codeMods.installsByTarget).toEqual(
      expect.arrayContaining([
        { target: "x86_64-linux-gnu", installs: 1 },
        { target: "universal", installs: 1 },
      ])
    );
    expect(onData.codeMods.topMods.map((m) => [m.slug, m.periodInstalls, m.latestVersion])).toEqual(
      [
        ["tgg.ucf", 1, "1.0.0"],
        ["maker.hud", 1, "0.1.0"],
      ]
    );
  });

  it("includes pendingCodeModReleases in /api/admin/stats when code mods are enabled", async () => {
    flagsSpy.mockResolvedValueOnce(true);
    const on = (await (await call("/api/admin/stats", modCookie)).json()) as {
      pendingPacks: number;
      pendingCodeModReleases: number;
    };
    expect(on.pendingPacks).toBe(1);
    expect(on.pendingCodeModReleases).toBe(1);

    flagsSpy.mockResolvedValueOnce(false);
    const off = (await (await call("/api/admin/stats", modCookie)).json()) as {
      pendingCodeModReleases: number;
    };
    expect(off.pendingCodeModReleases).toBe(0);
  });

  it("records a code_mod_installs row and bypasses edge caching on ?for=install", async () => {
    const sha = "a".repeat(64);
    const before = await db
      .select()
      .from(codeModInstalls)
      .where(eq(codeModInstalls.codeModId, "mod-ucf"));

    const installRes = await call(`/api/registry/packages/${sha}.zip?for=install`);
    expect(installRes.status).toBe(200);
    expect(installRes.headers.get("Cache-Control")).toBe("private, no-store");

    const updateRes = await call(`/api/registry/packages/${sha}.zip?for=update`);
    expect(updateRes.status).toBe(200);
    expect(updateRes.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");

    const after = await db
      .select()
      .from(codeModInstalls)
      .where(eq(codeModInstalls.codeModId, "mod-ucf"));
    expect(after).toHaveLength(before.length + 1);
    expect(after[after.length - 1]).toMatchObject({
      codeModId: "mod-ucf",
      releaseId: "rel-ucf-1",
      layoutId: "1111111111111111",
    });
  });
});
