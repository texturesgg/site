import * as stylex from "@stylexjs/stylex";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import {
  type AnalyticsPeriod,
  type AnalyticsPeriodNumber,
  type AnalyticsScope,
  type AnalyticsSeries,
  analyticsSearchSchema,
} from "@vgskins/shared";
import { type InferResponseType, parseResponse } from "hono/client";
import { api } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { EmptyState } from "@/ui/patterns/EmptyState";
import { Badge, Button, ToggleGroup, type ToggleOption } from "@/ui/primitives";
import { color, font, radius, space, text, tracking } from "@/ui/tokens.stylex";
import { AnalyticsChart, type ChartPoint } from "./-analytics-chart";

type AnalyticsData = InferResponseType<typeof api.admin.analytics.$get, 200>;
type CodeModAnalytics = NonNullable<AnalyticsData["codeMods"]>;

const PERIOD_OPTIONS: readonly ToggleOption<AnalyticsPeriod>[] = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
];

function periodQueryParam(period: AnalyticsPeriodNumber): AnalyticsPeriod {
  switch (period) {
    case 7:
      return "7";
    case 90:
      return "90";
    default:
      return "30";
  }
}

function parsePeriodOption(value: AnalyticsPeriod): AnalyticsPeriodNumber {
  switch (value) {
    case "7":
      return 7;
    case "90":
      return 90;
    default:
      return 30;
  }
}

const SCOPE_OPTIONS: readonly ToggleOption<AnalyticsScope>[] = [
  { value: "all", label: "All" },
  { value: "packs", label: "Texture packs" },
  { value: "codeMods", label: "Code mods" },
];

const numberFormat = new Intl.NumberFormat("en-US");
const syncedFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

const formatNumber = (value: number) => numberFormat.format(value);

function formatDelta(
  current: number,
  previous: number
): {
  label: string;
  tone: "positive" | "negative" | "neutral";
} {
  if (previous === 0) {
    if (current === 0) return { label: "0%", tone: "neutral" };
    return { label: "new", tone: "positive" };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct > 999) return { label: ">999%", tone: "positive" };
  if (pct > 0) return { label: `+${pct}%`, tone: "positive" };
  if (pct < 0) return { label: `${pct}%`, tone: "negative" };
  return { label: "0%", tone: "neutral" };
}

function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function formatReviewHours(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function formatTargetLabel(target: string): string {
  switch (target) {
    case "x86_64-linux-gnu":
      return "Linux x64";
    case "x86_64-pc-windows-gnu":
    case "x86_64-pc-windows-msvc":
      return "Windows x64";
    case "aarch64-apple-darwin":
      return "macOS arm64";
    case "x86_64-apple-darwin":
      return "macOS x64";
    case "universal":
      return "Universal (Luau / content)";
    default:
      return target;
  }
}

function formatBuilderLabel(builder: string): string {
  switch (builder) {
    case "image":
      return "container";
    case "external":
      return "mac runner";
    case "universal":
      return "no library";
    default:
      return builder;
  }
}

function formatKindLabel(kind: string | null): string {
  switch (kind) {
    case "script":
      return "Luau script";
    case "native":
      return "Native C";
    case "content":
      return "Content";
    default:
      return "Unchecked";
  }
}

function formatNetplayShort(netplay: string): string {
  switch (netplay) {
    case "code":
      return "Native code (must match)";
    case "files":
      return "Disc files (must match)";
    case "costumes":
      return "Costumes (checked)";
    case "data":
      return "Data / assets (free)";
    case "display":
      return "Display only (free)";
    case "offline":
      return "Offline only";
    default:
      return netplay;
  }
}

export const Route = createFileRoute("/_admin/analytics")({
  beforeLoad: ({ context }) => {
    if (context.role !== "admin") throw redirect({ to: "/admin" });
  },
  validateSearch: (search: Record<string, unknown>) => analyticsSearchSchema.parse(search),
  head: () => ({ meta: [{ title: "Analytics - textures.gg" }] }),
  component: AnalyticsPage,
});

const MOBILE = "@media (max-width: 639px)";
const MEDIUM = "@media (min-width: 640px)";
const WIDE = "@media (min-width: 1024px)";

const styles = stylex.create({
  section: { display: "flex", flexDirection: "column", gap: space.lg },
  toolbar: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.sm,
  },
  controls: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.sm,
  },
  syncedWrap: {
    display: "flex",
    alignItems: "center",
    gap: space.xs,
  },
  synced: { margin: 0, fontSize: text.sm, color: color.muted },
  metrics: {
    display: "grid",
    gap: space.sm,
    margin: 0,
  },
  metricsThree: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      [MEDIUM]: "repeat(2, minmax(0, 1fr))",
      [WIDE]: "repeat(3, minmax(0, 1fr))",
    },
  },
  metricsFour: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      [MEDIUM]: "repeat(2, minmax(0, 1fr))",
      [WIDE]: "repeat(4, minmax(0, 1fr))",
    },
  },
  metric: {
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    minWidth: 0,
  },
  metricTop: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.xs,
  },
  metricLabel: { fontSize: text.sm, color: color.muted },
  metricValue: {
    margin: 0,
    fontFamily: font.mono,
    fontSize: text.h2,
    lineHeight: 1.15,
    color: color.text,
  },
  metricValueAccent: { color: color.accentText },
  metricDetail: {
    margin: 0,
    fontSize: text.xs,
    color: color.muted,
    lineHeight: 1.4,
  },
  delta: {
    fontFamily: font.mono,
    fontSize: text.xs,
    fontWeight: 500,
    paddingInline: "7px",
    paddingBlock: "1px",
    borderRadius: radius.pill,
    backgroundColor: color.raise,
    whiteSpace: "nowrap",
  },
  deltaPositive: { color: color.success },
  deltaNegative: { color: color.danger },
  deltaNeutral: { color: color.muted },
  twoCol: {
    display: "grid",
    gridTemplateColumns: { default: "minmax(0, 1fr)", [WIDE]: "repeat(2, minmax(0, 1fr))" },
    gap: space.md,
  },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    minWidth: 0,
  },
  cardHead: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: space.md,
  },
  cardTitle: { margin: 0, fontSize: text.xl, fontWeight: 800, letterSpacing: tracking.tight },
  cardHint: { margin: 0, fontSize: text.sm, color: color.muted },
  chartStats: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.lg,
    margin: 0,
  },
  chartStat: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
  chartStatLabel: { fontSize: text.xs, color: color.muted },
  chartStatValue: { margin: 0, fontFamily: font.mono, fontSize: text.lg, color: color.text },
  bars: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  barRow: { display: "flex", flexDirection: "column", gap: space.xxs },
  barHead: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: space.sm,
    fontSize: text.sm,
  },
  barName: { color: color.text, textTransform: "capitalize" },
  barNamePlain: { color: color.text },
  barSub: { color: color.muted, fontSize: text.xs },
  barCount: { fontFamily: font.mono, color: color.text, whiteSpace: "nowrap" },
  barPct: { fontFamily: font.mono, color: color.muted, fontSize: text.xs },
  meter: {
    display: "block",
    height: "6px",
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: color.raise,
  },
  meterFill: {
    display: "block",
    height: "100%",
    borderRadius: radius.pill,
  },
  meterAccent: { backgroundColor: color.accent },
  meterSuccess: { backgroundColor: color.success },
  meterDanger: { backgroundColor: color.danger },
  meterMuted: { backgroundColor: color.muted },
  meterWidth: (share: number) => ({ width: `${share}%` }),
  well: {
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: color.raise,
  },
  wellRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
    fontSize: text.sm,
  },
  wellMeta: { margin: 0, fontSize: text.xs, color: color.muted },
  alertCount: { fontFamily: font.mono, color: color.danger },
  warnCount: { fontFamily: font.mono, color: color.accentText },
  okText: { margin: 0, fontSize: text.sm, color: color.success },
  inlineLink: {
    color: color.accentText,
    fontSize: text.sm,
    fontWeight: 600,
    textDecoration: { default: "none", ":hover": "underline" },
  },
  tableWrap: { overflowX: "auto" },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: { default: text.md, [MOBILE]: text.sm },
  },
  compactTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: { default: text.sm, [MOBILE]: text.xs },
  },
  hideMobile: {
    display: { default: "table-cell", [MOBILE]: "none" },
  },
  showMobileInline: {
    display: { default: "none", [MOBILE]: "inline" },
  },
  th: {
    paddingBlock: space.xs,
    paddingInline: { default: space.sm, [MOBILE]: space.xs },
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: color.line,
    fontSize: text.xs,
    fontWeight: 600,
    color: color.muted,
    textAlign: "left",
    whiteSpace: "nowrap",
  },
  td: {
    paddingBlock: space.sm,
    paddingInline: { default: space.sm, [MOBILE]: space.xs },
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: color.line,
    verticalAlign: "middle",
  },
  numeric: { textAlign: "right", fontFamily: font.mono, whiteSpace: "nowrap" },
  rank: { fontFamily: font.mono, color: color.muted, width: "2.5rem" },
  itemLink: {
    color: color.text,
    fontWeight: 600,
    textDecoration: { default: "none", ":hover": "underline" },
  },
  itemTitleRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
  },
  itemSub: {
    display: "block",
    fontSize: text.xs,
    color: color.muted,
    marginTop: "2px",
  },
  monoSub: { fontFamily: font.mono, fontSize: text.xs, color: color.muted },
  failureList: {
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  failureItem: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: color.raise,
  },
  failureHead: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: space.xs,
    fontSize: text.sm,
  },
  failureError: {
    margin: 0,
    fontFamily: font.mono,
    fontSize: text.xs,
    color: color.danger,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  subHeading: {
    margin: 0,
    fontSize: text.sm,
    fontWeight: 700,
    color: color.text,
  },
  divider: {
    height: "1px",
    backgroundColor: color.line,
    border: "none",
    margin: 0,
  },
  pillList: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  pillItem: {
    display: "inline-flex",
    alignItems: "center",
    gap: space.xs,
    paddingInline: space.sm,
    paddingBlock: space.xxs,
    borderRadius: radius.pill,
    backgroundColor: color.raise,
    fontSize: text.xs,
    color: color.muted,
  },
  pillCount: { fontFamily: font.mono, color: color.text },
  note: { margin: 0, fontSize: text.xs, lineHeight: 1.6, color: color.muted, maxWidth: "90ch" },
  skeleton: { height: "360px", borderRadius: radius.lg, backgroundColor: color.surface },
});

function AnalyticsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const period: AnalyticsPeriodNumber = search.days ?? 30;

  const analytics = useQuery({
    queryKey: ["admin", "analytics", period],
    queryFn: () =>
      parseResponse(api.admin.analytics.$get({ query: { days: periodQueryParam(period) } })),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const hasCodeMods = analytics.data?.codeMods !== null && analytics.data?.codeMods !== undefined;
  const scope: AnalyticsScope = hasCodeMods ? (search.scope ?? "all") : "packs";

  const updateSearch = (
    patch: Partial<{ days: AnalyticsPeriodNumber; scope: AnalyticsScope; series: AnalyticsSeries }>
  ) => {
    void navigate({
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
    });
  };

  return (
    <section aria-label="Analytics" {...stylex.props(styles.section)}>
      <div {...stylex.props(styles.toolbar)}>
        <div {...stylex.props(styles.controls)}>
          <ToggleGroup
            label="Period"
            value={periodQueryParam(period)}
            options={PERIOD_OPTIONS}
            onValueChange={(next) => updateSearch({ days: parsePeriodOption(next) })}
          />
          {hasCodeMods && (
            <ToggleGroup
              label="Section"
              value={scope}
              options={SCOPE_OPTIONS}
              onValueChange={(next) => updateSearch({ scope: next })}
            />
          )}
        </div>
        {analytics.data && (
          <div {...stylex.props(styles.syncedWrap)}>
            <p {...stylex.props(styles.synced)}>
              Updated{" "}
              <time dateTime={analytics.data.generatedAt}>
                {syncedFormat.format(new Date(analytics.data.generatedAt))}
              </time>
              {analytics.isFetching && " · refreshing"}
            </p>
            <Button
              variant="ghost"
              disabled={analytics.isFetching}
              onClick={() => void analytics.refetch()}
            >
              Refresh
            </Button>
          </div>
        )}
      </div>

      {analytics.isPending ? (
        <div aria-hidden="true" {...stylex.props(styles.skeleton)} />
      ) : analytics.isError ? (
        <EmptyState
          title="Analytics couldn't be loaded"
          body={analytics.error.message}
          action={<Button onClick={() => void analytics.refetch()}>Try again</Button>}
        />
      ) : (
        <AnalyticsContent
          data={analytics.data}
          scope={scope}
          requestedSeries={search.series}
          onSeriesChange={(next) => updateSearch({ series: next })}
        />
      )}
    </section>
  );
}

function AnalyticsContent({
  data,
  scope,
  requestedSeries,
  onSeriesChange,
}: {
  data: AnalyticsData;
  scope: AnalyticsScope;
  requestedSeries: AnalyticsSeries | undefined;
  onSeriesChange: (series: AnalyticsSeries) => void;
}) {
  const { overview, codeMods } = data;
  const showPacks = scope === "all" || scope === "packs" || !codeMods;
  const showCodeMods = Boolean(codeMods) && (scope === "all" || scope === "codeMods");

  const seriesOptions: ToggleOption<AnalyticsSeries>[] = [];
  if (showPacks) {
    seriesOptions.push({ value: "packDownloads", label: "Pack downloads" });
  }
  if (showCodeMods) {
    seriesOptions.push({ value: "codeModInstalls", label: "Mod installs" });
  }
  seriesOptions.push({ value: "signups", label: "Sign-ups" });
  if (showPacks) {
    seriesOptions.push({ value: "packs", label: "Pack uploads" });
  }
  if (showCodeMods) {
    seriesOptions.push({ value: "codeModReleases", label: "Mod releases" });
  }
  if (showPacks) {
    seriesOptions.push({ value: "engagement", label: "Likes & comments" });
  }

  const activeSeries: AnalyticsSeries =
    requestedSeries && seriesOptions.some((opt) => opt.value === requestedSeries)
      ? requestedSeries
      : seriesOptions[0].value;

  const { points, unitLabel, tone, hint } = buildSeries(data, activeSeries);
  const seriesTotal = points.reduce((sum, point) => sum + point.value, 0);
  const seriesPeak = Math.max(0, ...points.map((point) => point.value));
  const dailyAverage = seriesTotal / Math.max(1, data.elapsedDays);

  const periodEngagement = overview.periodVotes + overview.periodComments;
  const prevEngagement = overview.prevPeriodVotes + overview.prevPeriodComments;

  const useThreeColGrid = showPacks && showCodeMods;

  return (
    <>
      <dl
        aria-label="Key figures"
        {...stylex.props(
          styles.metrics,
          useThreeColGrid ? styles.metricsThree : styles.metricsFour
        )}
      >
        {showPacks && (
          <MetricCard
            label={`Pack downloads (${data.days}d)`}
            value={formatNumber(overview.packDownloads)}
            delta={formatDelta(overview.packDownloads, overview.prevPackDownloads)}
            deltaTitle={`Compared with previous ${data.days} days (${formatNumber(overview.prevPackDownloads)})`}
            detail={`${formatNumber(overview.allTimePackDownloads)} all time`}
            accent
          />
        )}

        {showCodeMods && codeMods && (
          <MetricCard
            label={`Code mod installs (${data.days}d)`}
            value={formatNumber(codeMods.overview.periodInstalls)}
            delta={formatDelta(
              codeMods.overview.periodInstalls,
              codeMods.overview.prevPeriodInstalls
            )}
            deltaTitle={`Compared with previous ${data.days} days (${formatNumber(codeMods.overview.prevPeriodInstalls)})`}
            detail={`${formatNumber(codeMods.overview.allTimeInstalls)} all time`}
            accent
          />
        )}

        {showPacks && (
          <MetricCard
            label="Public packs"
            value={formatNumber(overview.approvedPacks)}
            delta={formatDelta(overview.newApprovedPacks, overview.prevNewApprovedPacks)}
            deltaTitle={`Published in period vs previous ${data.days} days (${formatNumber(overview.prevNewApprovedPacks)})`}
            detail={`+${formatNumber(overview.newApprovedPacks)} published · ${formatNumber(overview.totalPacks)} total non-deleted`}
          />
        )}

        {showCodeMods && codeMods && (
          <MetricCard
            label="Published code mods"
            value={formatNumber(codeMods.overview.publishedMods)}
            delta={formatDelta(codeMods.overview.newMods, codeMods.overview.prevNewMods)}
            deltaTitle={`New mods created in period vs previous ${data.days} days (${formatNumber(codeMods.overview.prevNewMods)})`}
            detail={`${formatNumber(codeMods.overview.officialMods)} official · ${formatNumber(codeMods.overview.communityMods)} community · ${formatNumber(codeMods.overview.uniqueAuthors)} authors`}
          />
        )}

        {scope === "codeMods" && codeMods ? (
          <>
            <MetricCard
              label={`Mod releases (${data.days}d)`}
              value={formatNumber(codeMods.overview.newReleases)}
              delta={formatDelta(codeMods.overview.newReleases, codeMods.overview.prevNewReleases)}
              deltaTitle={`Compared with previous ${data.days} days (${formatNumber(codeMods.overview.prevNewReleases)})`}
              detail={`${formatNumber(codeMods.overview.approvedReleases)} approved · ${formatNumber(codeMods.overview.pendingReleases)} waiting for review`}
            />
            <MetricCard
              label="Median review time"
              value={formatReviewHours(codeMods.overview.medianReviewHours)}
              detail={`${formatNumber(codeMods.overview.checkRunsInPeriod)} pre-review check builds in period`}
            />
          </>
        ) : (
          <>
            <MetricCard
              label={`New sign-ups (${data.days}d)`}
              value={formatNumber(overview.newUsers)}
              delta={formatDelta(overview.newUsers, overview.prevNewUsers)}
              deltaTitle={`Native sign-ups vs previous ${data.days} days (${formatNumber(overview.prevNewUsers)})`}
              detail={`${formatNumber(overview.nativeUsers)} native · ${formatNumber(overview.importedUsers)} imported${overview.bannedUsers > 0 ? ` · ${formatNumber(overview.bannedUsers)} banned` : ""}`}
            />
            <MetricCard
              label={`Likes & comments (${data.days}d)`}
              value={formatNumber(periodEngagement)}
              delta={formatDelta(periodEngagement, prevEngagement)}
              deltaTitle={`Compared with previous ${data.days} days (${formatNumber(prevEngagement)})`}
              detail={`${formatNumber(overview.periodVotes)} likes · ${formatNumber(overview.periodComments)} comments (${formatNumber(overview.totalVotes + overview.totalComments)} all time)`}
            />
          </>
        )}
      </dl>

      <section aria-labelledby="activity-heading" {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.cardHead)}>
          <div>
            <h2 id="activity-heading" {...stylex.props(styles.cardTitle)}>
              Daily activity
            </h2>
            <p {...stylex.props(styles.cardHint)}>{hint}</p>
          </div>
          <dl {...stylex.props(styles.chartStats)}>
            <div {...stylex.props(styles.chartStat)}>
              <dt {...stylex.props(styles.chartStatLabel)}>In period</dt>
              <dd {...stylex.props(styles.chartStatValue)}>{formatNumber(seriesTotal)}</dd>
            </div>
            <div {...stylex.props(styles.chartStat)}>
              <dt {...stylex.props(styles.chartStatLabel)}>Daily avg</dt>
              <dd {...stylex.props(styles.chartStatValue)}>{dailyAverage.toFixed(1)}</dd>
            </div>
            <div {...stylex.props(styles.chartStat)}>
              <dt {...stylex.props(styles.chartStatLabel)}>Peak day</dt>
              <dd {...stylex.props(styles.chartStatValue)}>{formatNumber(seriesPeak)}</dd>
            </div>
          </dl>
        </div>

        <ToggleGroup
          label="Activity metric"
          value={activeSeries}
          options={seriesOptions}
          onValueChange={onSeriesChange}
        />

        <AnalyticsChart points={points} unitLabel={unitLabel} tone={tone} />
      </section>

      {showCodeMods && codeMods && <CodeModHealthSection codeMods={codeMods} days={data.days} />}

      {showPacks && <PackHealthSection data={data} />}

      {showCodeMods && codeMods && <TopCodeModsCard codeMods={codeMods} days={data.days} />}

      {showPacks && <TopPacksCard data={data} />}

      <p {...stylex.props(styles.note)}>
        Pack downloads count deduplicated full-pack downloads (once per minute per client, excluding
        deleted packs); single-file DAT downloads aren&apos;t included.{" "}
        {codeMods &&
          "Code mod installs count deduplicated first-install package requests (?for=install); daily install history starts once install logging is live, while all-time totals include earlier installs. "}
        Daily averages divide by exact elapsed UTC days in the window ({data.elapsedDays.toFixed(1)}
        d), and percentage changes compare against the immediately preceding window of equal length.
      </p>
    </>
  );
}

function buildSeries(
  data: AnalyticsData,
  series: AnalyticsSeries
): {
  points: ChartPoint[];
  unitLabel: string;
  tone: "accent" | "success" | "text";
  hint: string;
} {
  switch (series) {
    case "packDownloads":
      return {
        points: data.activity.map((day) => ({ day: day.day, value: day.packDownloads })),
        unitLabel: "Pack downloads",
        tone: "accent",
        hint: "Deduplicated full-pack downloads on non-deleted packs, by UTC day",
      };
    case "codeModInstalls":
      return {
        points: data.activity.map((day) => ({ day: day.day, value: day.codeModInstalls })),
        unitLabel: "Mod installs",
        tone: "success",
        hint: "First-install package downloads (?for=install), by UTC day",
      };
    case "signups":
      return {
        points: data.activity.map((day) => ({ day: day.day, value: day.signups })),
        unitLabel: "Sign-ups",
        tone: "text",
        hint: "Native account registrations (excludes imported stub accounts), by UTC day",
      };
    case "packs":
      return {
        points: data.activity.map((day) => ({ day: day.day, value: day.packs })),
        unitLabel: "Pack uploads",
        tone: "success",
        hint: "Non-deleted texture packs uploaded per UTC day",
      };
    case "codeModReleases":
      return {
        points: data.activity.map((day) => ({ day: day.day, value: day.codeModReleases })),
        unitLabel: "Mod releases",
        tone: "accent",
        hint: "Code mod releases pushed to the registry per UTC day",
      };
    case "engagement":
      return {
        points: data.activity.map((day) => ({
          day: day.day,
          value: day.votes + day.comments,
          detail: `${day.votes} likes · ${day.comments} comments`,
        })),
        unitLabel: "Likes & comments",
        tone: "text",
        hint: "Pack likes and comments on non-deleted packs, by UTC day",
      };
  }
}

function MetricCard({
  label,
  value,
  detail,
  delta,
  deltaTitle,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  delta?: { label: string; tone: "positive" | "negative" | "neutral" };
  deltaTitle?: string;
  accent?: boolean;
}) {
  return (
    <div {...stylex.props(styles.metric)}>
      <div {...stylex.props(styles.metricTop)}>
        <dt {...stylex.props(styles.metricLabel)}>{label}</dt>
        {delta && (
          <span
            title={deltaTitle}
            {...stylex.props(
              styles.delta,
              delta.tone === "positive" && styles.deltaPositive,
              delta.tone === "negative" && styles.deltaNegative,
              delta.tone === "neutral" && styles.deltaNeutral
            )}
          >
            {delta.label}
          </span>
        )}
      </div>
      <dd {...stylex.props(styles.metricValue, accent && styles.metricValueAccent)}>{value}</dd>
      <p {...stylex.props(styles.metricDetail)}>{detail}</p>
    </div>
  );
}

function statusMeterTone(status: string) {
  switch (status) {
    case "approved":
      return styles.meterSuccess;
    case "pending":
      return styles.meterAccent;
    case "corrupted":
    case "rejected":
    case "failed":
    case "withdrawn":
      return styles.meterDanger;
    default:
      return styles.meterMuted;
  }
}

function PackHealthSection({ data }: { data: AnalyticsData }) {
  const { overview, packStatuses, packProcessingIssues, topTargets } = data;
  const pendingCount = packStatuses.find((row) => row.status === "pending")?.count ?? 0;
  const hasIssues =
    packProcessingIssues.failedMods > 0 ||
    packProcessingIssues.failedImages > 0 ||
    packProcessingIssues.stuckProcessing > 0;
  const topTargetPeak = Math.max(1, ...topTargets.map((row) => row.periodDownloads));

  return (
    <div {...stylex.props(styles.twoCol)}>
      <section aria-labelledby="pack-health-heading" {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.cardHead)}>
          <div>
            <h2 id="pack-health-heading" {...stylex.props(styles.cardTitle)}>
              Texture pack catalog
            </h2>
            <p {...stylex.props(styles.cardHint)}>
              {formatNumber(overview.totalPacks)} non-deleted packs by status
            </p>
          </div>
          {pendingCount > 0 && (
            <Link to="/admin" {...stylex.props(styles.inlineLink)}>
              Review {formatNumber(pendingCount)} pending
            </Link>
          )}
        </div>

        <ul {...stylex.props(styles.bars)}>
          {packStatuses.map((status) => {
            const share = overview.totalPacks > 0 ? (status.count / overview.totalPacks) * 100 : 0;
            return (
              <li key={status.status} {...stylex.props(styles.barRow)}>
                <span {...stylex.props(styles.barHead)}>
                  <span {...stylex.props(styles.barName)}>{status.status}</span>
                  <span>
                    <span {...stylex.props(styles.barCount)}>{formatNumber(status.count)}</span>{" "}
                    <span {...stylex.props(styles.barPct)}>({Math.round(share)}%)</span>
                  </span>
                </span>
                <span {...stylex.props(styles.meter)}>
                  <span
                    {...stylex.props(
                      styles.meterFill,
                      statusMeterTone(status.status),
                      styles.meterWidth(Math.min(100, share))
                    )}
                  />
                </span>
              </li>
            );
          })}
        </ul>

        <div {...stylex.props(styles.well)}>
          {hasIssues ? (
            <>
              <div {...stylex.props(styles.wellRow)}>
                <span>Processing attention</span>
                <span {...stylex.props(styles.alertCount)}>
                  {formatNumber(
                    packProcessingIssues.failedMods +
                      packProcessingIssues.failedImages +
                      packProcessingIssues.stuckProcessing
                  )}{" "}
                  issues
                </span>
              </div>
              <p {...stylex.props(styles.wellMeta)}>
                {formatNumber(packProcessingIssues.failedMods)} failed DAT validations ·{" "}
                {formatNumber(packProcessingIssues.failedImages)} failed image jobs ·{" "}
                {formatNumber(packProcessingIssues.stuckProcessing)} stuck processing (&gt;1h)
              </p>
            </>
          ) : (
            <p {...stylex.props(styles.okText)}>
              No failed mod validations, failed image jobs, or stuck uploads.
            </p>
          )}
        </div>
      </section>

      <section aria-labelledby="targets-heading" {...stylex.props(styles.card)}>
        <div>
          <h2 id="targets-heading" {...stylex.props(styles.cardTitle)}>
            Top targets
          </h2>
          <p {...stylex.props(styles.cardHint)}>
            Characters, stages, and UI driving pack downloads in the last {data.days} days
          </p>
        </div>

        {topTargets.length === 0 ? (
          <EmptyState
            title="No pack downloads in this period"
            body={`No approved texture packs were downloaded in the last ${data.days} days.`}
          />
        ) : (
          <ul {...stylex.props(styles.bars)}>
            {topTargets.map((target) => {
              const share = (target.periodDownloads / topTargetPeak) * 100;
              return (
                <li key={target.id} {...stylex.props(styles.barRow)}>
                  <span {...stylex.props(styles.barHead)}>
                    <span {...stylex.props(styles.barNamePlain)}>
                      {target.name}{" "}
                      <span {...stylex.props(styles.barSub)}>
                        · {target.category} · {formatNumber(target.packCount)}{" "}
                        {target.packCount === 1 ? "pack" : "packs"}
                      </span>
                    </span>
                    <span {...stylex.props(styles.barCount)}>
                      {formatNumber(target.periodDownloads)}
                    </span>
                  </span>
                  <span {...stylex.props(styles.meter)}>
                    <span
                      {...stylex.props(
                        styles.meterFill,
                        styles.meterAccent,
                        styles.meterWidth(Math.min(100, share))
                      )}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function CodeModHealthSection({ codeMods, days }: { codeMods: CodeModAnalytics; days: number }) {
  const totalReleases = codeMods.releaseStatuses.reduce((sum, row) => sum + row.count, 0);
  const totalInstallsByTarget = codeMods.installsByTarget.reduce(
    (sum, row) => sum + row.installs,
    0
  );

  return (
    <div {...stylex.props(styles.twoCol)}>
      <section aria-labelledby="builds-heading" {...stylex.props(styles.card)}>
        <div>
          <h2 id="builds-heading" {...stylex.props(styles.cardTitle)}>
            Code mod build pipeline
          </h2>
          <p {...stylex.props(styles.cardHint)}>
            Builds in the last {days} days plus any currently queued or running
          </p>
        </div>

        {codeMods.buildsByTarget.length === 0 ? (
          <EmptyState
            title="No builds in this period"
            body={`No code mod builds ran in the last ${days} days.`}
          />
        ) : (
          <div {...stylex.props(styles.tableWrap)}>
            <table {...stylex.props(styles.compactTable)}>
              <thead>
                <tr>
                  <th scope="col" {...stylex.props(styles.th)}>
                    Target
                  </th>
                  <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                    Passed
                  </th>
                  <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                    Failed
                  </th>
                  <th scope="col" {...stylex.props(styles.th, styles.numeric, styles.hideMobile)}>
                    Active
                  </th>
                  <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                    Median
                  </th>
                </tr>
              </thead>
              <tbody>
                {codeMods.buildsByTarget.map((row) => {
                  const finished = row.succeeded + row.failed;
                  const passRate =
                    finished > 0 ? `${Math.round((row.succeeded / finished) * 100)}%` : "—";
                  return (
                    <tr key={`${row.target}:${row.builder}`}>
                      <td {...stylex.props(styles.td)}>
                        <span {...stylex.props(styles.barNamePlain)}>
                          {formatTargetLabel(row.target)}
                        </span>
                        <span {...stylex.props(styles.itemSub)}>
                          {formatBuilderLabel(row.builder)} · pass {passRate}
                          {row.inFlight > 0 && (
                            <span {...stylex.props(styles.showMobileInline)}>
                              {" "}
                              · {formatNumber(row.inFlight)} active
                            </span>
                          )}
                        </span>
                      </td>
                      <td {...stylex.props(styles.td, styles.numeric)}>
                        {formatNumber(row.succeeded)}
                      </td>
                      <td {...stylex.props(styles.td, styles.numeric)}>
                        <span {...stylex.props(row.failed > 0 && styles.alertCount)}>
                          {formatNumber(row.failed)}
                        </span>
                      </td>
                      <td {...stylex.props(styles.td, styles.numeric, styles.hideMobile)}>
                        <span {...stylex.props(row.inFlight > 0 && styles.warnCount)}>
                          {formatNumber(row.inFlight)}
                        </span>
                      </td>
                      <td {...stylex.props(styles.td, styles.numeric)}>
                        {formatDurationSeconds(row.medianSeconds)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {codeMods.recentBuildFailures.length > 0 && (
          <>
            <hr {...stylex.props(styles.divider)} />
            <h3 {...stylex.props(styles.subHeading)}>Recent build failures</h3>
            <ul {...stylex.props(styles.failureList)}>
              {codeMods.recentBuildFailures.map((failure) => (
                <li key={failure.buildId} {...stylex.props(styles.failureItem)}>
                  <div {...stylex.props(styles.failureHead)}>
                    <Link
                      to="/games/$slug/mods/$modId/review/$releaseId"
                      params={{
                        slug: failure.gameSlug,
                        modId: failure.modSlug,
                        releaseId: failure.releaseId,
                      }}
                      {...stylex.props(styles.itemLink)}
                    >
                      {failure.modName} v{failure.version}
                    </Link>
                    <span {...stylex.props(styles.monoSub)}>
                      {formatTargetLabel(failure.target)} · {relativeTime(failure.createdAt)}
                    </span>
                  </div>
                  {failure.error && (
                    <p title={failure.error} {...stylex.props(styles.failureError)}>
                      {failure.error}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="registry-mix-heading" {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.cardHead)}>
          <div>
            <h2 id="registry-mix-heading" {...stylex.props(styles.cardTitle)}>
              Code mod registry &amp; review
            </h2>
            <p {...stylex.props(styles.cardHint)}>
              {formatNumber(totalReleases)} releases · median review{" "}
              {formatReviewHours(codeMods.overview.medianReviewHours)} ·{" "}
              {formatNumber(codeMods.overview.checkRunsInPeriod)} check runs ({days}d)
            </p>
          </div>
          {codeMods.overview.pendingReleases > 0 && (
            <Link to="/admin" {...stylex.props(styles.inlineLink)}>
              Review {formatNumber(codeMods.overview.pendingReleases)} pending
            </Link>
          )}
        </div>

        {codeMods.releaseStatuses.length > 0 && (
          <ul {...stylex.props(styles.bars)}>
            {codeMods.releaseStatuses.map((status) => {
              const share = totalReleases > 0 ? (status.count / totalReleases) * 100 : 0;
              return (
                <li key={status.status} {...stylex.props(styles.barRow)}>
                  <span {...stylex.props(styles.barHead)}>
                    <span {...stylex.props(styles.barName)}>{status.status}</span>
                    <span>
                      <span {...stylex.props(styles.barCount)}>{formatNumber(status.count)}</span>{" "}
                      <span {...stylex.props(styles.barPct)}>({Math.round(share)}%)</span>
                    </span>
                  </span>
                  <span {...stylex.props(styles.meter)}>
                    <span
                      {...stylex.props(
                        styles.meterFill,
                        statusMeterTone(status.status),
                        styles.meterWidth(Math.min(100, share))
                      )}
                    />
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {codeMods.modKinds.length > 0 && (
          <>
            <hr {...stylex.props(styles.divider)} />
            <h3 {...stylex.props(styles.subHeading)}>Published mods by kind</h3>
            <ul {...stylex.props(styles.pillList)}>
              {codeMods.modKinds.map((entry) => (
                <li key={entry.kind} {...stylex.props(styles.pillItem)}>
                  <span>{formatKindLabel(entry.kind)}</span>
                  <span {...stylex.props(styles.pillCount)}>{formatNumber(entry.count)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {codeMods.netplayMix.length > 0 && (
          <>
            <hr {...stylex.props(styles.divider)} />
            <h3 {...stylex.props(styles.subHeading)}>Netplay classes</h3>
            <ul {...stylex.props(styles.pillList)}>
              {codeMods.netplayMix.map((entry) => (
                <li key={entry.netplay} {...stylex.props(styles.pillItem)}>
                  <span>{formatNetplayShort(entry.netplay)}</span>
                  <span {...stylex.props(styles.pillCount)}>{formatNumber(entry.count)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {codeMods.installsByTarget.length > 0 && (
          <>
            <hr {...stylex.props(styles.divider)} />
            <h3 {...stylex.props(styles.subHeading)}>Installs by platform ({days}d)</h3>
            <ul {...stylex.props(styles.bars)}>
              {codeMods.installsByTarget.map((row) => {
                const share =
                  totalInstallsByTarget > 0 ? (row.installs / totalInstallsByTarget) * 100 : 0;
                return (
                  <li key={row.target} {...stylex.props(styles.barRow)}>
                    <span {...stylex.props(styles.barHead)}>
                      <span {...stylex.props(styles.barNamePlain)}>
                        {formatTargetLabel(row.target)}
                      </span>
                      <span>
                        <span {...stylex.props(styles.barCount)}>{formatNumber(row.installs)}</span>{" "}
                        <span {...stylex.props(styles.barPct)}>({Math.round(share)}%)</span>
                      </span>
                    </span>
                    <span {...stylex.props(styles.meter)}>
                      <span
                        {...stylex.props(
                          styles.meterFill,
                          styles.meterSuccess,
                          styles.meterWidth(Math.min(100, share))
                        )}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {codeMods.competition && (
          <div {...stylex.props(styles.well)}>
            <div {...stylex.props(styles.wellRow)}>
              <span>Mod competition ({codeMods.competition.id})</span>
              <Link to="/competition-audit" {...stylex.props(styles.inlineLink)}>
                Open audit
              </Link>
            </div>
            <p {...stylex.props(styles.wellMeta)}>
              {formatNumber(codeMods.competition.listedEntries)} listed entries (
              {formatNumber(codeMods.competition.entries)} total) ·{" "}
              {formatNumber(codeMods.competition.validVotes)} valid votes
              {codeMods.competition.voidedVotes > 0
                ? ` (${formatNumber(codeMods.competition.voidedVotes)} voided)`
                : ""}{" "}
              · {formatNumber(codeMods.competition.followClaims)} follow claims
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function TopCodeModsCard({ codeMods, days }: { codeMods: CodeModAnalytics; days: number }) {
  return (
    <section aria-labelledby="top-mods-heading" {...stylex.props(styles.card)}>
      <div>
        <h2 id="top-mods-heading" {...stylex.props(styles.cardTitle)}>
          Most installed code mods
        </h2>
        <p {...stylex.props(styles.cardHint)}>
          Ranked by first installs in the last {days} days, then all-time installs
        </p>
      </div>

      {codeMods.topMods.length === 0 ? (
        <EmptyState
          title="No published code mods yet"
          body="Approved code mods appear here once their first release is published."
        />
      ) : (
        <div {...stylex.props(styles.tableWrap)}>
          <table {...stylex.props(styles.table)}>
            <thead>
              <tr>
                <th scope="col" {...stylex.props(styles.th, styles.hideMobile)}>
                  #
                </th>
                <th scope="col" {...stylex.props(styles.th)}>
                  Code mod
                </th>
                <th scope="col" {...stylex.props(styles.th, styles.hideMobile)}>
                  Kind
                </th>
                <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                  In {days}d
                </th>
                <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                  All time
                </th>
              </tr>
            </thead>
            <tbody>
              {codeMods.topMods.map((mod, index) => (
                <tr key={mod.id}>
                  <td {...stylex.props(styles.td, styles.rank, styles.hideMobile)}>{index + 1}</td>
                  <td {...stylex.props(styles.td)}>
                    <div {...stylex.props(styles.itemTitleRow)}>
                      <Link
                        to="/games/$slug/mods/$modId"
                        params={{ slug: mod.gameSlug, modId: mod.slug }}
                        {...stylex.props(styles.itemLink)}
                      >
                        {mod.name}
                      </Link>
                      {mod.official && <Badge tone="accent">Official</Badge>}
                    </div>
                    <span {...stylex.props(styles.itemSub)}>
                      <span {...stylex.props(styles.monoSub)}>{mod.slug}</span>
                      {mod.latestVersion ? ` · v${mod.latestVersion}` : ""}
                      {mod.publisherName || mod.authorName
                        ? ` · ${mod.publisherName ?? mod.authorName}`
                        : ""}
                      <span {...stylex.props(styles.showMobileInline)}>
                        {" "}
                        · {formatKindLabel(mod.kind)}
                      </span>
                    </span>
                  </td>
                  <td {...stylex.props(styles.td, styles.hideMobile)}>
                    <Badge>{formatKindLabel(mod.kind)}</Badge>
                  </td>
                  <td {...stylex.props(styles.td, styles.numeric)}>
                    {formatNumber(mod.periodInstalls)}
                  </td>
                  <td {...stylex.props(styles.td, styles.numeric)}>
                    {formatNumber(mod.allTimeInstalls)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TopPacksCard({ data }: { data: AnalyticsData }) {
  return (
    <section aria-labelledby="top-packs-heading" {...stylex.props(styles.card)}>
      <div>
        <h2 id="top-packs-heading" {...stylex.props(styles.cardTitle)}>
          Most downloaded texture packs
        </h2>
        <p {...stylex.props(styles.cardHint)}>
          Approved packs with downloads in the last {data.days} days
        </p>
      </div>

      {data.topPacks.length === 0 ? (
        <EmptyState
          title="No pack downloads in this period"
          body={`No approved texture packs were downloaded in the last ${data.days} days.`}
        />
      ) : (
        <div {...stylex.props(styles.tableWrap)}>
          <table {...stylex.props(styles.table)}>
            <thead>
              <tr>
                <th scope="col" {...stylex.props(styles.th, styles.hideMobile)}>
                  #
                </th>
                <th scope="col" {...stylex.props(styles.th)}>
                  Pack
                </th>
                <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                  In {data.days}d
                </th>
                <th scope="col" {...stylex.props(styles.th, styles.numeric)}>
                  All time
                </th>
                <th scope="col" {...stylex.props(styles.th, styles.numeric, styles.hideMobile)}>
                  Likes
                </th>
              </tr>
            </thead>
            <tbody>
              {data.topPacks.map((pack, index) => (
                <tr key={pack.id}>
                  <td {...stylex.props(styles.td, styles.rank, styles.hideMobile)}>{index + 1}</td>
                  <td {...stylex.props(styles.td)}>
                    <Link
                      to="/games/$slug/packs/$packSlug"
                      params={{ slug: pack.gameSlug, packSlug: pack.slug }}
                      {...stylex.props(styles.itemLink)}
                    >
                      {pack.title}
                    </Link>
                    <span {...stylex.props(styles.itemSub)}>
                      {pack.gameShortName} · {pack.targetName}
                      {pack.authorName ? ` · ${pack.authorName}` : ""}
                    </span>
                  </td>
                  <td {...stylex.props(styles.td, styles.numeric)}>
                    {formatNumber(pack.periodDownloads)}
                  </td>
                  <td {...stylex.props(styles.td, styles.numeric)}>
                    {formatNumber(pack.allTimeDownloads)}
                  </td>
                  <td {...stylex.props(styles.td, styles.numeric, styles.hideMobile)}>
                    {formatNumber(pack.votes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
