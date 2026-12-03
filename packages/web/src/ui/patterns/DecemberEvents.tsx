import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { COMPETITION, competitionOpen } from "@vgskins/shared/competition";
import {
  ADVENT_DAYS_META,
  isDayUnlocked,
  type PublishedAdventDayMeta,
} from "@/content/advent-2026/meta";
import { Badge } from "../primitives";
import { shared } from "../primitives/shared";
import { color, font, radius, space, text, tracking } from "../tokens.stylex";

const PHONE = "@media (max-width: 640px)";

const styles = stylex.create({
  grid: {
    display: "grid",
    gridTemplateColumns: { default: "repeat(2, minmax(0, 1fr))", [PHONE]: "minmax(0, 1fr)" },
    gap: space.sm,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    height: "100%",
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
    backgroundColor: { default: color.surface, ":hover": color.raise },
    color: color.text,
    textDecoration: "none",
  },
  head: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  title: { fontSize: text.h3, fontWeight: 800, letterSpacing: tracking.tight },
  description: { margin: 0, fontSize: text.md, lineHeight: 1.5, color: color.muted },
  footer: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    marginTop: "auto",
  },
  meta: { fontFamily: font.mono, fontSize: text.xs, color: color.muted, whiteSpace: "nowrap" },
  cta: { fontSize: text.sm, fontWeight: 600, color: color.accentText, whiteSpace: "nowrap" },
});

/** End of the December 2026 Advent & competition showcase (end of Dec 25 Pacific). */
const DECEMBER_EVENTS_END = "2026-12-26T08:00:00.000Z";

/** Whether the December events cards are in season at `now` (ms). */
export function isDecemberEventsVisible(now: number = Date.now()): boolean {
  return now >= Date.parse(COMPETITION.eligibleFrom) && now < Date.parse(DECEMBER_EVENTS_END);
}

/** Home-page spotlight for Advent of Mods 2026 and the $500 mod competition. */
export function DecemberEvents() {
  const now = Date.now();
  if (!isDecemberEventsVisible(now)) return null;
  const unlockedDays = ADVENT_DAYS_META.filter((entry) => isDayUnlocked(entry, now));
  const latestPublished = unlockedDays
    .filter((entry): entry is PublishedAdventDayMeta => entry.published)
    .at(-1);

  const compIsOpen = competitionOpen(now);
  const compBeforeOpen = now < Date.parse(COMPETITION.opens);
  const compBadge = compIsOpen ? "Open now" : compBeforeOpen ? "Opens Dec 4" : "Voting closed";
  const compBadgeTone = compIsOpen || compBeforeOpen ? "accent" : "neutral";

  const adventBadge = latestPublished
    ? `Day ${latestPublished.day}`
    : unlockedDays.length > 0
      ? `Day ${unlockedDays.length}`
      : "Dec 1 to 25";

  const adventDescription = latestPublished
    ? `A new playable Luau mod and short code guide every day through Dec 25. Latest: Day ${latestPublished.day}, ${latestPublished.title}.`
    : "A new playable Luau mod and short code guide every day from Dec 1 through Dec 25.";

  const adventMeta =
    unlockedDays.length > 0 ? `${unlockedDays.length} / 25 unlocked` : "Dec 1 to Dec 25";

  return (
    <section aria-label="December events">
      <ul {...stylex.props(styles.grid)}>
        <li>
          <Link to="/advent-2026" {...stylex.props(styles.card, shared.focusRing)}>
            <span {...stylex.props(styles.head)}>
              <span {...stylex.props(styles.title)}>Advent of Mods 2026</span>
              <Badge tone="accent">{adventBadge}</Badge>
            </span>
            <p {...stylex.props(styles.description)}>{adventDescription}</p>
            <span {...stylex.props(styles.footer)}>
              <span {...stylex.props(styles.meta)}>{adventMeta}</span>
              <span {...stylex.props(styles.cta)}>Open calendar</span>
            </span>
          </Link>
        </li>
        <li>
          <Link to="/competition" {...stylex.props(styles.card, shared.focusRing)}>
            <span {...stylex.props(styles.head)}>
              <span {...stylex.props(styles.title)}>$500 Mod Competition</span>
              <Badge tone={compBadgeTone}>{compBadge}</Badge>
            </span>
            <p {...stylex.props(styles.description)}>
              Build a Melee mod for tgg-melee and enter Dec 4 to Dec 18. Community votes decide the
              top three ($250 / $150 / $100).
            </p>
            <span {...stylex.props(styles.footer)}>
              <span {...stylex.props(styles.meta)}>Dec 4 to Dec 18</span>
              <span {...stylex.props(styles.cta)}>
                {compIsOpen ? "Entries & voting" : "Rules & prizes"}
              </span>
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
