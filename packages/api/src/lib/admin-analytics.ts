import {
  codeModBuilds,
  codeModCheckRuns,
  codeModInstalls,
  codeModLayouts,
  codeModReleases,
  codeMods,
  comments,
  competitionEntries,
  competitionFollowClaims,
  competitionVotes,
  type Database,
  downloads,
  games,
  mods,
  packs,
  targets,
  users,
  votes,
} from "@vgskins/db";
import { COMPETITION } from "@vgskins/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";

const DAY_MS = 24 * 60 * 60 * 1000;
const STUCK_PROCESSING_MS = 60 * 60 * 1000;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function sumCounts(rows: { count: number }[]): number {
  return rows.reduce((total, row) => total + row.count, 0);
}

async function loadCodeModAnalytics(
  db: Database,
  {
    startAt,
    prevStartAt,
  }: {
    startAt: Date;
    prevStartAt: Date;
  }
) {
  const startMs = startAt.getTime();
  const prevStartMs = prevStartAt.getTime();
  const installDay = sql<string>`date(${codeModInstalls.installedAt} / 1000, 'unixepoch')`;
  const releaseDay = sql<string>`date(${codeModReleases.createdAt} / 1000, 'unixepoch')`;
  const targetExpr = sql<string>`coalesce(${codeModLayouts.target}, 'universal')`;
  const builderExpr = sql<string>`coalesce(${codeModLayouts.builder}, 'universal')`;
  const periodInstallCount = count(codeModInstalls.id);

  const [
    [modSummary],
    releaseStatuses,
    [releasePeriodSummary],
    releaseActivity,
    installActivity,
    [prevInstallsRow],
    installsByTarget,
    approvedReleases,
    reviewedReleases,
    buildStatsRows,
    succeededBuildDurations,
    netplayMixRows,
    recentBuildFailures,
    [checkRunsRow],
    topModRows,
    [compEntriesRow],
    [compVotesRow],
    [compClaimsRow],
  ] = await Promise.all([
    db
      .select({
        totalMods: count(),
        officialMods:
          sql<number>`coalesce(sum(case when ${codeMods.official} = 1 then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        communityMods:
          sql<number>`coalesce(sum(case when ${codeMods.official} = 0 then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        uniqueAuthors: sql<number>`count(distinct ${codeMods.userId})`.mapWith(Number),
        allTimeInstalls: sql<number>`coalesce(sum(${codeMods.downloadCount}), 0)`.mapWith(Number),
        newMods:
          sql<number>`coalesce(sum(case when ${codeMods.createdAt} >= ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        prevNewMods:
          sql<number>`coalesce(sum(case when ${codeMods.createdAt} >= ${prevStartMs} and ${codeMods.createdAt} < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(codeMods)
      .where(isNull(codeMods.deletedAt)),
    db
      .select({ status: codeModReleases.status, count: count() })
      .from(codeModReleases)
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .where(isNull(codeMods.deletedAt))
      .groupBy(codeModReleases.status)
      .orderBy(desc(count())),
    db
      .select({
        prevNewReleases:
          sql<number>`coalesce(sum(case when ${codeModReleases.createdAt} >= ${prevStartMs} and ${codeModReleases.createdAt} < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        approvedInPeriod:
          sql<number>`coalesce(sum(case when ${codeModReleases.status} = 'approved' and ${codeModReleases.publishedAt} >= ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(codeModReleases)
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .where(isNull(codeMods.deletedAt)),
    db
      .select({ day: releaseDay, count: count() })
      .from(codeModReleases)
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .where(and(isNull(codeMods.deletedAt), gte(codeModReleases.createdAt, startAt)))
      .groupBy(releaseDay)
      .orderBy(asc(releaseDay)),
    db
      .select({ day: installDay, count: count() })
      .from(codeModInstalls)
      .innerJoin(codeMods, eq(codeMods.id, codeModInstalls.codeModId))
      .where(and(isNull(codeMods.deletedAt), gte(codeModInstalls.installedAt, startAt)))
      .groupBy(installDay)
      .orderBy(asc(installDay)),
    db
      .select({ count: count() })
      .from(codeModInstalls)
      .innerJoin(codeMods, eq(codeMods.id, codeModInstalls.codeModId))
      .where(
        and(
          isNull(codeMods.deletedAt),
          gte(codeModInstalls.installedAt, prevStartAt),
          lt(codeModInstalls.installedAt, startAt)
        )
      ),
    db
      .select({ target: targetExpr, installs: count() })
      .from(codeModInstalls)
      .innerJoin(codeMods, eq(codeMods.id, codeModInstalls.codeModId))
      .leftJoin(codeModLayouts, eq(codeModLayouts.id, codeModInstalls.layoutId))
      .where(and(isNull(codeMods.deletedAt), gte(codeModInstalls.installedAt, startAt)))
      .groupBy(targetExpr)
      .orderBy(desc(count())),
    db
      .select({
        codeModId: codeModReleases.codeModId,
        version: codeModReleases.version,
        kind: codeModReleases.kind,
        createdAt: codeModReleases.createdAt,
      })
      .from(codeModReleases)
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .where(and(isNull(codeMods.deletedAt), eq(codeModReleases.status, "approved")))
      .orderBy(desc(codeModReleases.createdAt)),
    db
      .select({
        createdAt: codeModReleases.createdAt,
        reviewedAt: codeModReleases.reviewedAt,
      })
      .from(codeModReleases)
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .where(
        and(
          isNull(codeMods.deletedAt),
          isNotNull(codeModReleases.reviewedAt),
          gte(codeModReleases.reviewedAt, startAt)
        )
      ),
    db
      .select({
        target: targetExpr,
        builder: builderExpr,
        succeeded:
          sql<number>`coalesce(sum(case when ${codeModBuilds.status} = 'succeeded' then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        failed:
          sql<number>`coalesce(sum(case when ${codeModBuilds.status} = 'failed' then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        inFlight:
          sql<number>`coalesce(sum(case when ${codeModBuilds.status} in ('queued', 'building') then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(codeModBuilds)
      .innerJoin(codeModReleases, eq(codeModReleases.id, codeModBuilds.releaseId))
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .leftJoin(codeModLayouts, eq(codeModLayouts.id, codeModBuilds.layoutId))
      .where(
        and(
          isNull(codeMods.deletedAt),
          or(
            gte(codeModBuilds.createdAt, startAt),
            inArray(codeModBuilds.status, ["queued", "building"])
          )
        )
      )
      .groupBy(targetExpr, builderExpr)
      .orderBy(desc(count())),
    db
      .select({
        target: targetExpr,
        createdAt: codeModBuilds.createdAt,
        finishedAt: codeModBuilds.finishedAt,
      })
      .from(codeModBuilds)
      .innerJoin(codeModReleases, eq(codeModReleases.id, codeModBuilds.releaseId))
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .leftJoin(codeModLayouts, eq(codeModLayouts.id, codeModBuilds.layoutId))
      .where(
        and(
          isNull(codeMods.deletedAt),
          eq(codeModBuilds.status, "succeeded"),
          isNotNull(codeModBuilds.finishedAt),
          gte(codeModBuilds.createdAt, startAt)
        )
      ),
    db
      .select({
        netplay: codeModBuilds.netplay,
        count: sql<number>`count(distinct ${codeModReleases.codeModId})`.mapWith(Number),
      })
      .from(codeModBuilds)
      .innerJoin(codeModReleases, eq(codeModReleases.id, codeModBuilds.releaseId))
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .where(
        and(
          isNull(codeMods.deletedAt),
          eq(codeModReleases.status, "approved"),
          eq(codeModBuilds.status, "succeeded"),
          isNotNull(codeModBuilds.netplay)
        )
      )
      .groupBy(codeModBuilds.netplay)
      .orderBy(desc(sql`count(distinct ${codeModReleases.codeModId})`)),
    db
      .select({
        buildId: codeModBuilds.id,
        releaseId: codeModReleases.id,
        modSlug: codeMods.slug,
        modName: codeMods.name,
        gameSlug: games.slug,
        version: codeModReleases.version,
        target: targetExpr,
        error: codeModBuilds.error,
        createdAt: codeModBuilds.createdAt,
      })
      .from(codeModBuilds)
      .innerJoin(codeModReleases, eq(codeModReleases.id, codeModBuilds.releaseId))
      .innerJoin(codeMods, eq(codeMods.id, codeModReleases.codeModId))
      .innerJoin(games, eq(games.id, codeMods.gameId))
      .leftJoin(codeModLayouts, eq(codeModLayouts.id, codeModBuilds.layoutId))
      .where(
        and(
          isNull(codeMods.deletedAt),
          eq(codeModBuilds.status, "failed"),
          gte(codeModBuilds.createdAt, startAt)
        )
      )
      .orderBy(desc(codeModBuilds.createdAt))
      .limit(8),
    db
      .select({ count: count() })
      .from(codeModCheckRuns)
      .where(gte(codeModCheckRuns.createdAt, startAt)),
    db
      .select({
        id: codeMods.id,
        slug: codeMods.slug,
        name: codeMods.name,
        gameSlug: games.slug,
        publisherName: codeMods.publisherName,
        authorName: users.name,
        official: codeMods.official,
        periodInstalls: periodInstallCount,
        allTimeInstalls: codeMods.downloadCount,
      })
      .from(codeMods)
      .innerJoin(games, eq(games.id, codeMods.gameId))
      .leftJoin(users, eq(users.id, codeMods.userId))
      .leftJoin(
        codeModInstalls,
        and(eq(codeModInstalls.codeModId, codeMods.id), gte(codeModInstalls.installedAt, startAt))
      )
      .where(
        and(
          isNull(codeMods.deletedAt),
          exists(
            db
              .select({ id: codeModReleases.id })
              .from(codeModReleases)
              .where(
                and(
                  eq(codeModReleases.codeModId, codeMods.id),
                  eq(codeModReleases.status, "approved")
                )
              )
          )
        )
      )
      .groupBy(codeMods.id)
      .orderBy(desc(periodInstallCount), desc(codeMods.downloadCount), asc(codeMods.slug))
      .limit(15),
    db
      .select({
        total: count(),
        listed:
          sql<number>`coalesce(sum(case when ${competitionEntries.postUrl} is not null then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(competitionEntries)
      .where(eq(competitionEntries.competition, COMPETITION.id)),
    db
      .select({
        valid:
          sql<number>`coalesce(sum(case when ${competitionVotes.voidedAt} is null then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        voided:
          sql<number>`coalesce(sum(case when ${competitionVotes.voidedAt} is not null then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(competitionVotes)
      .where(eq(competitionVotes.competition, COMPETITION.id)),
    db
      .select({ count: count() })
      .from(competitionFollowClaims)
      .where(eq(competitionFollowClaims.competition, COMPETITION.id)),
  ]);

  // Deduplicate approved releases to each mod's latest approved version.
  const latestApprovedByMod = new Map<string, { version: string; kind: string | null }>();
  for (const row of approvedReleases) {
    if (!latestApprovedByMod.has(row.codeModId)) {
      latestApprovedByMod.set(row.codeModId, { version: row.version, kind: row.kind });
    }
  }

  const kindCounts = new Map<string, number>();
  for (const { kind } of latestApprovedByMod.values()) {
    const key = kind ?? "unknown";
    kindCounts.set(key, (kindCounts.get(key) ?? 0) + 1);
  }
  const modKinds = [...kindCounts.entries()]
    .map(([kind, total]) => ({ kind, count: total }))
    .sort((a, b) => b.count - a.count);

  const reviewHours = reviewedReleases.flatMap((row) => {
    if (!row.reviewedAt) return [];
    const diff = row.reviewedAt.getTime() - row.createdAt.getTime();
    return diff >= 0 ? [diff / (60 * 60 * 1000)] : [];
  });

  const durationsByTarget = new Map<string, number[]>();
  for (const row of succeededBuildDurations) {
    if (!row.finishedAt) continue;
    const seconds = (row.finishedAt.getTime() - row.createdAt.getTime()) / 1000;
    if (seconds < 0) continue;
    const list = durationsByTarget.get(row.target) ?? [];
    list.push(seconds);
    durationsByTarget.set(row.target, list);
  }

  const buildsByTarget = buildStatsRows.map((row) => ({
    target: row.target,
    builder: row.builder,
    succeeded: row.succeeded,
    failed: row.failed,
    inFlight: row.inFlight,
    medianSeconds: median(durationsByTarget.get(row.target) ?? []),
  }));

  const pendingReleases = releaseStatuses.find((row) => row.status === "pending")?.count ?? 0;

  const netplayMix = netplayMixRows
    .filter(
      (row): row is { netplay: NonNullable<typeof row.netplay>; count: number } =>
        row.netplay !== null
    )
    .map((row) => ({ netplay: row.netplay, count: row.count }));

  const hasCompetitionData =
    compEntriesRow.total > 0 || compVotesRow.valid > 0 || compClaimsRow.count > 0;

  return {
    installActivity,
    releaseActivity,
    data: {
      overview: {
        periodInstalls: sumCounts(installActivity),
        prevPeriodInstalls: prevInstallsRow.count,
        allTimeInstalls: modSummary.allTimeInstalls,
        totalMods: modSummary.totalMods,
        publishedMods: latestApprovedByMod.size,
        officialMods: modSummary.officialMods,
        communityMods: modSummary.communityMods,
        uniqueAuthors: modSummary.uniqueAuthors,
        newMods: modSummary.newMods,
        prevNewMods: modSummary.prevNewMods,
        newReleases: sumCounts(releaseActivity),
        prevNewReleases: releasePeriodSummary.prevNewReleases,
        approvedReleases: releasePeriodSummary.approvedInPeriod,
        pendingReleases,
        checkRunsInPeriod: checkRunsRow.count,
        medianReviewHours: median(reviewHours),
      },
      releaseStatuses,
      modKinds,
      netplayMix,
      buildsByTarget,
      installsByTarget,
      recentBuildFailures: recentBuildFailures.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
      })),
      topMods: topModRows.map((row) => {
        const latest = latestApprovedByMod.get(row.id);
        return {
          ...row,
          kind: latest?.kind ?? null,
          latestVersion: latest?.version ?? null,
        };
      }),
      competition: hasCompetitionData
        ? {
            id: COMPETITION.id,
            entries: compEntriesRow.total,
            listedEntries: compEntriesRow.listed,
            validVotes: compVotesRow.valid,
            voidedVotes: compVotesRow.voided,
            followClaims: compClaimsRow.count,
          }
        : null,
    },
  };
}

export async function loadAdminAnalytics(
  db: Database,
  { days, includeCodeMods }: { days: number; includeCodeMods: boolean }
) {
  const now = new Date();
  const startAt = new Date(now);
  startAt.setUTCHours(0, 0, 0, 0);
  startAt.setUTCDate(startAt.getUTCDate() - days + 1);

  const windowMs = Math.max(DAY_MS, now.getTime() - startAt.getTime());
  const prevStartAt = new Date(startAt.getTime() - windowMs);
  const elapsedDays = windowMs / DAY_MS;
  const stuckCutoff = new Date(now.getTime() - STUCK_PROCESSING_MS);

  const startMs = startAt.getTime();
  const prevStartMs = prevStartAt.getTime();
  const stuckCutoffMs = stuckCutoff.getTime();

  const downloadDay = sql<string>`date(${downloads.downloadedAt} / 1000, 'unixepoch')`;
  const signupDay = sql<string>`date(${users.createdAt} / 1000, 'unixepoch')`;
  const packDay = sql<string>`date(${packs.createdAt} / 1000, 'unixepoch')`;
  const voteDay = sql<string>`date(${votes.createdAt} / 1000, 'unixepoch')`;
  const commentDay = sql<string>`date(${comments.createdAt} / 1000, 'unixepoch')`;
  const periodDownloadCount = count(downloads.id);

  const [
    downloadActivity,
    [prevPackDownloadsRow],
    [userSummary],
    signupActivity,
    [packSummary],
    [failedModsRow],
    packStatuses,
    packActivity,
    [voteSummary],
    voteActivity,
    [commentSummary],
    commentActivity,
    topPacks,
    topTargets,
    codeModResult,
  ] = await Promise.all([
    db
      .select({ day: downloadDay, count: count() })
      .from(downloads)
      .innerJoin(packs, eq(downloads.packId, packs.id))
      .where(and(isNull(packs.deletedAt), gte(downloads.downloadedAt, startAt)))
      .groupBy(downloadDay)
      .orderBy(asc(downloadDay)),
    db
      .select({ count: count() })
      .from(downloads)
      .innerJoin(packs, eq(downloads.packId, packs.id))
      .where(
        and(
          isNull(packs.deletedAt),
          gte(downloads.downloadedAt, prevStartAt),
          lt(downloads.downloadedAt, startAt)
        )
      ),
    db
      .select({
        totalUsers: count(),
        nativeUsers:
          sql<number>`coalesce(sum(case when ${users.source} is null then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        importedUsers:
          sql<number>`coalesce(sum(case when ${users.source} is not null then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        bannedUsers:
          sql<number>`coalesce(sum(case when ${users.banned} = 1 then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        prevNewUsers:
          sql<number>`coalesce(sum(case when ${users.source} is null and ${users.createdAt} >= ${prevStartMs} and ${users.createdAt} < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(users),
    db
      .select({ day: signupDay, count: count() })
      .from(users)
      .where(and(isNull(users.source), gte(users.createdAt, startAt)))
      .groupBy(signupDay)
      .orderBy(asc(signupDay)),
    db
      .select({
        allTimePackDownloads: sql<number>`coalesce(sum(${packs.downloadCount}), 0)`.mapWith(Number),
        newApprovedPacks:
          sql<number>`coalesce(sum(case when ${packs.status} = 'approved' and coalesce(${packs.publishedAt}, ${packs.createdAt}) >= ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        prevNewApprovedPacks:
          sql<number>`coalesce(sum(case when ${packs.status} = 'approved' and coalesce(${packs.publishedAt}, ${packs.createdAt}) >= ${prevStartMs} and coalesce(${packs.publishedAt}, ${packs.createdAt}) < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        prevNewPacks:
          sql<number>`coalesce(sum(case when ${packs.createdAt} >= ${prevStartMs} and ${packs.createdAt} < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        failedImages:
          sql<number>`coalesce(sum(case when ${packs.imageProcessingStatus} = 'failed' then 1 else 0 end), 0)`.mapWith(
            Number
          ),
        stuckProcessing:
          sql<number>`coalesce(sum(case when ${packs.status} = 'processing' and ${packs.updatedAt} < ${stuckCutoffMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(packs)
      .where(isNull(packs.deletedAt)),
    db
      .select({ count: count() })
      .from(mods)
      .innerJoin(packs, eq(mods.packId, packs.id))
      .where(and(isNull(packs.deletedAt), eq(mods.processingStatus, "failed"))),
    db
      .select({ status: packs.status, count: count() })
      .from(packs)
      .where(isNull(packs.deletedAt))
      .groupBy(packs.status)
      .orderBy(desc(count())),
    db
      .select({ day: packDay, count: count() })
      .from(packs)
      .where(and(isNull(packs.deletedAt), gte(packs.createdAt, startAt)))
      .groupBy(packDay)
      .orderBy(asc(packDay)),
    db
      .select({
        totalVotes: count(),
        prevPeriodVotes:
          sql<number>`coalesce(sum(case when ${votes.createdAt} >= ${prevStartMs} and ${votes.createdAt} < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(votes)
      .innerJoin(packs, eq(votes.packId, packs.id))
      .where(isNull(packs.deletedAt)),
    db
      .select({ day: voteDay, count: count() })
      .from(votes)
      .innerJoin(packs, eq(votes.packId, packs.id))
      .where(and(isNull(packs.deletedAt), gte(votes.createdAt, startAt)))
      .groupBy(voteDay)
      .orderBy(asc(voteDay)),
    db
      .select({
        totalComments: count(),
        prevPeriodComments:
          sql<number>`coalesce(sum(case when ${comments.createdAt} >= ${prevStartMs} and ${comments.createdAt} < ${startMs} then 1 else 0 end), 0)`.mapWith(
            Number
          ),
      })
      .from(comments)
      .innerJoin(packs, eq(comments.packId, packs.id))
      .where(isNull(packs.deletedAt)),
    db
      .select({ day: commentDay, count: count() })
      .from(comments)
      .innerJoin(packs, eq(comments.packId, packs.id))
      .where(and(isNull(packs.deletedAt), gte(comments.createdAt, startAt)))
      .groupBy(commentDay)
      .orderBy(asc(commentDay)),
    db
      .select({
        id: packs.id,
        title: packs.title,
        slug: packs.slug,
        gameSlug: games.slug,
        gameShortName: games.shortName,
        targetName: targets.name,
        authorName: users.name,
        periodDownloads: periodDownloadCount,
        allTimeDownloads: packs.downloadCount,
        votes: sql<number>`(select count(*) from votes where votes.pack_id = ${packs.id})`.mapWith(
          Number
        ),
      })
      .from(downloads)
      .innerJoin(packs, eq(downloads.packId, packs.id))
      .innerJoin(games, eq(packs.gameId, games.id))
      .innerJoin(targets, eq(packs.targetId, targets.id))
      .leftJoin(users, eq(packs.userId, users.id))
      .where(
        and(
          eq(packs.status, "approved"),
          isNull(packs.deletedAt),
          gte(downloads.downloadedAt, startAt)
        )
      )
      .groupBy(packs.id)
      .orderBy(desc(periodDownloadCount), desc(packs.downloadCount))
      .limit(15),
    db
      .select({
        id: targets.id,
        name: targets.name,
        category: targets.category,
        gameShortName: games.shortName,
        periodDownloads: count(downloads.id),
        packCount: sql<number>`count(distinct ${packs.id})`.mapWith(Number),
      })
      .from(downloads)
      .innerJoin(packs, eq(downloads.packId, packs.id))
      .innerJoin(targets, eq(packs.targetId, targets.id))
      .innerJoin(games, eq(targets.gameId, games.id))
      .where(
        and(
          eq(packs.status, "approved"),
          isNull(packs.deletedAt),
          gte(downloads.downloadedAt, startAt)
        )
      )
      .groupBy(targets.id)
      .orderBy(desc(count(downloads.id)))
      .limit(8),
    includeCodeMods ? loadCodeModAnalytics(db, { startAt, prevStartAt }) : Promise.resolve(null),
  ]);

  const packDownloadsByDay = new Map(downloadActivity.map((row) => [row.day, row.count]));
  const signupsByDay = new Map(signupActivity.map((row) => [row.day, row.count]));
  const packsByDay = new Map(packActivity.map((row) => [row.day, row.count]));
  const votesByDay = new Map(voteActivity.map((row) => [row.day, row.count]));
  const commentsByDay = new Map(commentActivity.map((row) => [row.day, row.count]));
  const modInstallsByDay = new Map(
    (codeModResult?.installActivity ?? []).map((row) => [row.day, row.count])
  );
  const modReleasesByDay = new Map(
    (codeModResult?.releaseActivity ?? []).map((row) => [row.day, row.count])
  );

  const activity = Array.from({ length: days }, (_, offset) => {
    const date = new Date(startAt);
    date.setUTCDate(startAt.getUTCDate() + offset);
    const day = date.toISOString().slice(0, 10);

    return {
      day,
      packDownloads: packDownloadsByDay.get(day) ?? 0,
      codeModInstalls: modInstallsByDay.get(day) ?? 0,
      signups: signupsByDay.get(day) ?? 0,
      packs: packsByDay.get(day) ?? 0,
      codeModReleases: modReleasesByDay.get(day) ?? 0,
      votes: votesByDay.get(day) ?? 0,
      comments: commentsByDay.get(day) ?? 0,
    };
  });

  const approvedPacks = packStatuses.find((row) => row.status === "approved")?.count ?? 0;
  const totalPacks = sumCounts(packStatuses);

  return {
    generatedAt: now.toISOString(),
    days,
    elapsedDays,
    overview: {
      packDownloads: sumCounts(downloadActivity),
      prevPackDownloads: prevPackDownloadsRow.count,
      allTimePackDownloads: packSummary.allTimePackDownloads,
      approvedPacks,
      totalPacks,
      newApprovedPacks: packSummary.newApprovedPacks,
      prevNewApprovedPacks: packSummary.prevNewApprovedPacks,
      newPacks: sumCounts(packActivity),
      prevNewPacks: packSummary.prevNewPacks,
      totalUsers: userSummary.totalUsers,
      nativeUsers: userSummary.nativeUsers,
      importedUsers: userSummary.importedUsers,
      bannedUsers: userSummary.bannedUsers,
      newUsers: sumCounts(signupActivity),
      prevNewUsers: userSummary.prevNewUsers,
      periodVotes: sumCounts(voteActivity),
      prevPeriodVotes: voteSummary.prevPeriodVotes,
      totalVotes: voteSummary.totalVotes,
      periodComments: sumCounts(commentActivity),
      prevPeriodComments: commentSummary.prevPeriodComments,
      totalComments: commentSummary.totalComments,
    },
    packStatuses,
    packProcessingIssues: {
      failedMods: failedModsRow.count,
      failedImages: packSummary.failedImages,
      stuckProcessing: packSummary.stuckProcessing,
    },
    activity,
    topPacks,
    topTargets,
    codeMods: codeModResult?.data ?? null,
  };
}
