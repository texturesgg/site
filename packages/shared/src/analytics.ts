import { z } from "zod";

export const ANALYTICS_PERIODS = ["7", "30", "90"] as const;
export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];
export type AnalyticsPeriodNumber = 7 | 30 | 90;

export const analyticsQuerySchema = z.object({
  days: z.enum(ANALYTICS_PERIODS).default("30"),
});

export const ANALYTICS_SCOPES = ["all", "packs", "codeMods"] as const;
export type AnalyticsScope = (typeof ANALYTICS_SCOPES)[number];

export const ANALYTICS_SERIES = [
  "packDownloads",
  "codeModInstalls",
  "signups",
  "packs",
  "codeModReleases",
  "engagement",
] as const;
export type AnalyticsSeries = (typeof ANALYTICS_SERIES)[number];

export const analyticsSearchSchema = z.object({
  days: z
    .union([z.literal(7), z.literal(30), z.literal(90)])
    .optional()
    .catch(undefined),
  scope: z.enum(ANALYTICS_SCOPES).optional().catch(undefined),
  series: z.enum(ANALYTICS_SERIES).optional().catch(undefined),
});
