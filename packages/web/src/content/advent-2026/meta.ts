export type AdventModKind = "gameplay" | "display" | "mode";

export type AdventApiRef = {
  label: string;
  href: string;
};

export type AdventAct = {
  id: 1 | 2 | 3 | 4;
  title: string;
  dates: string;
  summary: string;
};

export const ADVENT_ACTS: readonly AdventAct[] = [
  {
    id: 1,
    title: "Launch Ignition",
    dates: "Dec 1 – Dec 3",
    summary:
      "Small single-concept mods showing gameplay rules, display-only HUDs, and synced settings.",
  },
  {
    id: 2,
    title: "Competition Week 1",
    dates: "Dec 4 – Dec 10",
    summary:
      "Core tgg.luau 1.0 building blocks you can remix directly into a $500 competition entry.",
  },
  {
    id: 3,
    title: "Competition Week 2",
    dates: "Dec 11 – Dec 18",
    summary: "Timers, world-space overlays, persistent player stats, and custom win conditions.",
  },
  {
    id: 4,
    title: "Holiday Modes & Finale",
    dates: "Dec 19 – Dec 25",
    summary:
      "Shared-screen online modes, Melee Wrapped, and a Christmas roulette combining the month's rules.",
  },
] as const;

type AdventDayBase = {
  day: number;
  act: 1 | 2 | 3 | 4;
  dateLabel: string;
  /** UTC timestamp when the door opens (08:00Z = midnight Pacific). */
  unlockAt: string;
};

export type PublishedAdventDayMeta = AdventDayBase & {
  published: true;
  title: string;
  modId: string;
  kind: AdventModKind;
  summary: string;
  loc: number;
  apis: readonly AdventApiRef[];
  remixIdeas: readonly string[];
  clipUrl: string | null;
};

export type UpcomingAdventDayMeta = AdventDayBase & {
  published: false;
};

export type AdventDayMeta = PublishedAdventDayMeta | UpcomingAdventDayMeta;

function decUnlock(day: number): string {
  return `2026-12-${String(day).padStart(2, "0")}T08:00:00Z`;
}

function actFor(day: number): 1 | 2 | 3 | 4 {
  if (day <= 3) return 1;
  if (day <= 10) return 2;
  if (day <= 18) return 3;
  return 4;
}

const PUBLISHED_META: readonly PublishedAdventDayMeta[] = [
  {
    day: 1,
    act: 1,
    dateLabel: "Dec 1",
    unlockAt: decUnlock(1),
    published: true,
    title: "Black Ice",
    modId: "tgg.black-ice",
    kind: "gameplay",
    summary:
      "Cuts traction to 10% and air friction to 20% with a dash boost and ice trails. Everyone wavedashes like Luigi.",
    loc: 80,
    apis: [
      { label: "match_setup", href: "/docs/mods/latest/reference/events#match_setup" },
      { label: "fighter_spawn", href: "/docs/mods/latest/reference/events#fighter_spawn" },
      { label: "fighter:set_attribute", href: "/docs/mods/latest/reference/fighter" },
      { label: "draw.world_to_screen", href: "/docs/mods/latest/reference/draw" },
    ],
    remixIdeas: [
      "Scale GRAVITY down alongside TRACTION for low-gravity moon ice.",
      "Only apply ice physics when a fighter is above 80% so high-percent neutral turns slippery.",
      "Flip DASH_SPEED and AIR_SPEED per stock so every stock feels like a different physics preset.",
    ],
    clipUrl: null,
  },
  {
    day: 2,
    act: 1,
    dateLabel: "Dec 2",
    unlockAt: decUnlock(2),
    published: true,
    title: "Combo Counter",
    modId: "tgg.combo-counter",
    kind: "display",
    summary:
      "Rollback-safe hit counter, combo percent, and escalating hit flashes. Display-only so it stacks onto Competitive without splitting queues.",
    loc: 215,
    apis: [
      { label: "tgg.state", href: "/docs/mods/latest/concepts/state" },
      { label: "tgg.post / on.posted", href: "/docs/mods/latest/concepts/sim-and-view" },
      { label: "fighter_damaged", href: "/docs/mods/latest/reference/events#fighter_damaged" },
      { label: "draw.fighter_tint", href: "/docs/mods/latest/reference/draw" },
    ],
    remixIdeas: [
      "Track move variety by reading attacker.action on each hit and display a D-to-SSS Style Meter.",
      "Save each player's highest combo to tgg.data and show a personal-best callout when you beat it.",
      "Play a sound effect via tgg.sound.play whenever a combo crosses 5 hits or ends in a KO.",
    ],
    clipUrl: null,
  },
  {
    day: 3,
    act: 1,
    dateLabel: "Dec 3",
    unlockAt: decUnlock(3),
    published: true,
    title: "Vampire Melee",
    modId: "tgg.vampire-melee",
    kind: "gameplay",
    summary:
      "Landing hits heals the attacker for a configurable share of the damage dealt, with rising green heal popups.",
    loc: 95,
    apis: [
      { label: "fighter_damaged", href: "/docs/mods/latest/reference/events#fighter_damaged" },
      { label: "fighter:set_percent", href: "/docs/mods/latest/reference/fighter" },
      { label: "tgg.settings", href: "/docs/mods/latest/guides/settings" },
      { label: "draw.world_to_screen", href: "/docs/mods/latest/reference/draw" },
    ],
    remixIdeas: [
      "Reverse it into Thorns: reflect 30% of every hit's damage back onto the attacker.",
      "Only heal on aerial hits or tippers above 12% damage so big reads feel huge.",
      "Add a slow passive health drain in on.tick so both players have to stay aggressive to survive.",
    ],
    clipUrl: null,
  },
  {
    day: 4,
    act: 2,
    dateLabel: "Dec 4",
    unlockAt: decUnlock(4),
    published: true,
    title: "Turbo Melee",
    modId: "tgg.turbo-melee",
    kind: "gameplay",
    summary:
      "Cancel any normal, aerial, or hitting special the instant hitlag ends so you can chain attacks and movement freely online.",
    loc: 90,
    apis: [
      { label: "fighter_damaged", href: "/docs/mods/latest/reference/events#fighter_damaged" },
      { label: "fighter_update", href: "/docs/mods/latest/reference/events#fighter_update" },
      { label: "fighter:enter_action", href: "/docs/mods/latest/reference/fighter" },
      { label: "draw.fighter_tint", href: "/docs/mods/latest/reference/draw" },
    ],
    remixIdeas: [
      "Require each follow-up move to have a different action id than the last hit, just like Project M's anti-repeat rule.",
      "Grant 1 free midair jump reset alongside the cancel when you land an aerial offstage.",
      "Gate Turbo behind a meter that fills on hits or taunts so players earn a 5-second Turbo burst.",
    ],
    clipUrl: null,
  },
];

const BY_DAY = new Map<number, PublishedAdventDayMeta>(
  PUBLISHED_META.map((entry) => [entry.day, entry])
);

export const ADVENT_DAYS_META: readonly AdventDayMeta[] = Array.from(
  { length: 25 },
  (_, i): AdventDayMeta => {
    const day = i + 1;
    const published = BY_DAY.get(day);
    if (published) return published;
    return {
      day,
      act: actFor(day),
      dateLabel: `Dec ${day}`,
      unlockAt: decUnlock(day),
      published: false,
    };
  }
);

export function getAdventDayMeta(raw: string): AdventDayMeta | null {
  if (!/^\d{1,2}$/.test(raw)) return null;
  const day = Number(raw);
  if (!Number.isInteger(day) || day < 1 || day > 25) return null;
  return ADVENT_DAYS_META[day - 1] ?? null;
}

export function isDayUnlocked(entry: { unlockAt: string }, nowMs: number = Date.now()): boolean {
  return nowMs >= Date.parse(entry.unlockAt);
}

export const KIND_LABEL: Record<AdventModKind, string> = {
  gameplay: "Gameplay",
  display: "Display only",
  mode: "Online mode",
};
