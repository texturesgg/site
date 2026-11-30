import day01Guide from "./day-01.md?raw";
import day02Guide from "./day-02.md?raw";
import day03Guide from "./day-03.md?raw";
import day04Guide from "./day-04.md?raw";
import {
  ADVENT_ACTS,
  ADVENT_DAYS_META,
  type AdventAct,
  type AdventApiRef,
  type AdventModKind,
  isDayUnlocked,
  KIND_LABEL,
  type PublishedAdventDayMeta,
  type UpcomingAdventDayMeta,
} from "./meta";

export { ADVENT_ACTS, isDayUnlocked, KIND_LABEL };
export type { AdventAct, AdventApiRef, AdventModKind };

export type PublishedAdventDay = PublishedAdventDayMeta & {
  guide: string;
};

export type AdventDay = PublishedAdventDay | UpcomingAdventDayMeta;

const GUIDES: Readonly<Record<number, string>> = {
  1: day01Guide,
  2: day02Guide,
  3: day03Guide,
  4: day04Guide,
};

export const ADVENT_DAYS: readonly AdventDay[] = ADVENT_DAYS_META.map((entry): AdventDay => {
  if (!entry.published) return entry;
  return { ...entry, guide: GUIDES[entry.day] ?? "" };
});

export function getAdventDay(raw: string): AdventDay | null {
  if (!/^\d{1,2}$/.test(raw)) return null;
  const day = Number(raw);
  if (!Number.isInteger(day) || day < 1 || day > 25) return null;
  return ADVENT_DAYS[day - 1] ?? null;
}

export function isDayVisible(
  entry: AdventDay,
  options: { nowMs?: number; isAdmin?: boolean } = {}
): entry is PublishedAdventDay {
  if (!entry.published) return false;
  if (options.isAdmin) return true;
  return isDayUnlocked(entry, options.nowMs);
}
