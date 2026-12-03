import * as stylex from "@stylexjs/stylex";
import { useLocation } from "@tanstack/react-router";
import { useState } from "react";
import { CloseIcon } from "../icons";
import { IconButton, TextLink } from "../primitives";
import { color, space, text } from "../tokens.stylex";
import { layout } from "./layout";

export type AnnouncementRoute =
  | "/tools/blender"
  | "/tools"
  | "/advent-2026"
  | "/competition"
  | "/download"
  | "/docs/mods";

export type AnnouncementLink = {
  readonly to: AnnouncementRoute;
  readonly label: string;
};

export type AnnouncementItem = {
  readonly id: string;
  readonly message: string;
  readonly links: readonly AnnouncementLink[];
  /** Optional ISO timestamp; hidden before this instant. */
  readonly startsAt?: string;
  /** Optional ISO timestamp (exclusive); hidden once reached. */
  readonly endsAt?: string;
};

/**
 * Ordered announcement queue: the highest-priority item whose schedule window
 * includes the current time is eligible to show. A new id shows again to
 * people who dismissed a previous announcement.
 */
export const ANNOUNCEMENTS: readonly AnnouncementItem[] = [
  {
    id: "tgg-blender-launch",
    message:
      "tgg-blender is out — edit Melee .dat models in Blender with MEP-1 checks and live hot-reload.",
    links: [{ to: "/tools/blender", label: "Get tgg-blender" }],
    startsAt: "2026-12-01T00:00:00Z",
    endsAt: "2026-12-26T08:00:00Z",
  },
  {
    id: "dec-2026-events",
    message: "tgg-melee 1.0 is live with 25 days of Luau mods and a $500 mod competition.",
    links: [
      { to: "/advent-2026", label: "Advent of Mods" },
      { to: "/competition", label: "Mod competition" },
    ],
    startsAt: "2026-12-01T00:00:00Z",
    endsAt: "2026-12-26T08:00:00Z",
  },
];

const storageKey = (id: string) => `announcement-dismissed:${id}`;

const styles = stylex.create({
  bar: {
    backgroundColor: color.surface,
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: color.line,
  },
  inner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    fontSize: text.sm,
  },
  message: { margin: 0, paddingBlock: space.xs, color: color.muted },
});

function isWithinSchedule(item: AnnouncementItem, now: number): boolean {
  if (item.startsAt && now < Date.parse(item.startsAt)) return false;
  if (item.endsAt && now >= Date.parse(item.endsAt)) return false;
  return true;
}

/**
 * Pick the active announcement for `now` and `pathname`, hiding the bar if the
 * viewer dismissed the active item or is already visiting one of its targets.
 */
export function selectAnnouncement({
  items = ANNOUNCEMENTS,
  now = Date.now(),
  pathname,
  dismissedIds = [],
}: {
  items?: readonly AnnouncementItem[];
  now?: number;
  pathname: string;
  dismissedIds?: readonly string[];
}): AnnouncementItem | null {
  const active = items.find((item) => isWithinSchedule(item, now));
  if (!active) return null;
  if (dismissedIds.includes(active.id)) return null;
  if (active.links.some((link) => pathname === link.to || pathname.startsWith(`${link.to}/`))) {
    return null;
  }
  return active;
}

function wasDismissed(id: string): boolean {
  try {
    return localStorage.getItem(storageKey(id)) !== null;
  } catch {
    return false;
  }
}

export function Announcement() {
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const active = selectAnnouncement({ pathname, dismissedIds: dismissed });
  if (!active || wasDismissed(active.id)) {
    return null;
  }

  const dismiss = () => {
    setDismissed((ids) => [...ids, active.id]);
    try {
      localStorage.setItem(storageKey(active.id), "1");
    } catch {
      // Storage can be unavailable; it stays closed for this visit.
    }
  };

  return (
    <section aria-label="Announcement" {...stylex.props(styles.bar)}>
      <div {...stylex.props(layout.container, styles.inner)}>
        <p {...stylex.props(styles.message)}>
          {active.message}{" "}
          {active.links.map((link, index) => (
            <span key={link.to}>
              {index > 0 && " · "}
              <TextLink to={link.to}>{link.label}</TextLink>
            </span>
          ))}
        </p>
        <IconButton label="Dismiss" icon={<CloseIcon />} onClick={dismiss} />
      </div>
    </section>
  );
}
