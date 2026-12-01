import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PRIMARY_GAME_SLUG } from "@vgskins/shared";
import {
  ADVENT_ACTS,
  ADVENT_DAYS,
  isDayUnlocked,
  isDayVisible,
  KIND_LABEL,
} from "@/content/advent-2026/days";
import { useAuth } from "@/contexts/auth-context";
import { appLinks } from "@/lib/app-links";
import { requireFeatureFlag } from "@/lib/feature-flags";
import { InstallActions } from "@/ui/patterns/InstallActions";
import { layout } from "@/ui/patterns/layout";
import { PageHeader } from "@/ui/patterns/PageHeader";
import { Badge, TextLink } from "@/ui/primitives";
import { color, font, motion, radius, space, text, tracking } from "@/ui/tokens.stylex";

export const Route = createFileRoute("/advent-2026/")({
  loader: async ({ context }) => {
    await requireFeatureFlag(context.queryClient, "codeMods");
  },
  head: () => ({
    meta: [
      { title: "Advent of Mods 2026 - textures.gg" },
      {
        name: "description",
        content:
          "25 days of small Luau Melee mods and mini-guides for tgg-melee, Dec 1 through Dec 25, 2026.",
      },
    ],
  }),
  component: AdventIndex,
});

const WIDE = "@media (min-width: 840px)";

const styles = stylex.create({
  page: { display: "flex", flexDirection: "column", gap: space.xxl },
  overview: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", [WIDE]: "1.15fr 0.85fr" },
    gap: space.md,
  },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
  },
  cardTitle: {
    margin: 0,
    fontSize: text.xl,
    fontWeight: 800,
    letterSpacing: tracking.tight,
  },
  cardBody: {
    margin: 0,
    fontSize: text.md,
    lineHeight: 1.55,
    color: color.muted,
  },
  linksRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.md,
    marginTop: space.xxs,
    fontSize: text.sm,
  },
  acts: { display: "flex", flexDirection: "column", gap: space.xxl },
  actSection: { display: "flex", flexDirection: "column", gap: space.md },
  actHead: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space.xs,
  },
  actTitleGroup: { display: "flex", flexDirection: "column", gap: space.xxs },
  actTitle: {
    margin: 0,
    fontSize: text.h3,
    fontWeight: 800,
    letterSpacing: tracking.tight,
  },
  actSummary: { margin: 0, fontSize: text.sm, color: color.muted },
  actDates: { fontFamily: font.mono, fontSize: text.sm, color: color.muted },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))",
    gap: space.sm,
  },
  doorLink: {
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: { default: color.surface, ":hover": color.raise },
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: { default: color.line, ":hover": color.lineStrong },
    color: color.text,
    textDecoration: "none",
    transition: `background-color ${motion.fast} ${motion.easing}, border-color ${motion.fast} ${motion.easing}`,
    outline: { default: "none", ":focus-visible": `2px solid ${color.accentText}` },
    outlineOffset: "2px",
  },
  doorLocked: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    gap: space.md,
    minHeight: "120px",
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
    color: color.muted,
  },
  doorTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
  },
  dayNum: { fontFamily: font.mono, fontSize: text.xs, color: color.muted },
  doorBadges: { display: "flex", flexWrap: "wrap", gap: space.xxs },
  doorTitle: { margin: 0, fontSize: text.lg, fontWeight: 700, color: color.text },
  doorSummary: {
    margin: 0,
    fontSize: text.sm,
    lineHeight: 1.45,
    color: color.muted,
  },
  doorApi: {
    marginTop: "auto",
    paddingTop: space.xs,
    fontFamily: font.mono,
    fontSize: text.xs,
    color: color.accentText,
  },
  lockedLabel: { margin: 0, fontSize: text.sm, color: color.muted },
});

function AdventIndex() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const nowMs = Date.now();

  return (
    <div {...stylex.props(layout.container, layout.page, styles.page)}>
      <PageHeader
        title="Advent of Mods 2026"
        description="A new playable Luau mod for tgg-melee every day from Dec 1 through Dec 25, with a short guide showing the exact API behind each trick."
      />

      <section {...stylex.props(styles.overview)} aria-label="How Advent of Mods works">
        <div {...stylex.props(styles.card)}>
          <h2 {...stylex.props(styles.cardTitle)}>One rolling online queue</h2>
          <p {...stylex.props(styles.cardBody)}>
            Install the official Advent set once to match into each day&apos;s featured gameplay mod
            without splitting matchmaking across 25 queues. Display-only days stack directly onto
            Competitive.
          </p>
          <InstallActions
            href={appLinks.set("advent-2026")}
            label="Install the Advent set in the textures.gg app"
            command="tgg set get advent-2026"
          />
          <div {...stylex.props(styles.linksRow)}>
            <TextLink
              to="/games/$slug/sets/$setName"
              params={{ slug: PRIMARY_GAME_SLUG, setName: "advent-2026" }}
            >
              View Advent set
            </TextLink>
            <TextLink to="/games/$slug/mods" params={{ slug: PRIMARY_GAME_SLUG }}>
              Browse all mods
            </TextLink>
          </div>
        </div>

        <div {...stylex.props(styles.card)}>
          <h2 {...stylex.props(styles.cardTitle)}>Learn the API and remix a mod</h2>
          <p {...stylex.props(styles.cardBody)}>
            Every door pairs the playable mod with a short guide walking through its core Luau code
            and rollback invariants. Community remixes of Advent mods are eligible for the Dec 4 to
            Dec 18 mod competition ($500 in prizes).
          </p>
          <div {...stylex.props(styles.linksRow)}>
            <TextLink to="/competition">Mod competition ($500)</TextLink>
            <TextLink to="/docs/mods">Read the mod docs</TextLink>
          </div>
        </div>
      </section>

      <div {...stylex.props(styles.acts)}>
        {ADVENT_ACTS.map((act) => {
          const days = ADVENT_DAYS.filter((d) => d.act === act.id);
          return (
            <section
              key={act.id}
              aria-labelledby={`act-${act.id}`}
              {...stylex.props(styles.actSection)}
            >
              <div {...stylex.props(styles.actHead)}>
                <div {...stylex.props(styles.actTitleGroup)}>
                  <h2 id={`act-${act.id}`} {...stylex.props(styles.actTitle)}>
                    Act {act.id}: {act.title}
                  </h2>
                  <p {...stylex.props(styles.actSummary)}>{act.summary}</p>
                </div>
                <span {...stylex.props(styles.actDates)}>{act.dates}</span>
              </div>

              <div {...stylex.props(styles.grid)}>
                {days.map((entry) => {
                  const visible = isDayVisible(entry, { nowMs, isAdmin });
                  if (!visible) {
                    return (
                      <div key={entry.day} {...stylex.props(styles.doorLocked)}>
                        <div {...stylex.props(styles.doorTop)}>
                          <span {...stylex.props(styles.dayNum)}>
                            Day {entry.day} · {entry.dateLabel}
                          </span>
                        </div>
                        <p {...stylex.props(styles.lockedLabel)}>Opens {entry.dateLabel}</p>
                      </div>
                    );
                  }

                  const preview = !isDayUnlocked(entry, nowMs);
                  const primaryApi = entry.apis[0]?.label;

                  return (
                    <Link
                      key={entry.day}
                      to="/advent-2026/$day"
                      params={{ day: String(entry.day) }}
                      {...stylex.props(styles.doorLink)}
                    >
                      <div {...stylex.props(styles.doorTop)}>
                        <span {...stylex.props(styles.dayNum)}>
                          Day {entry.day} · {entry.dateLabel}
                        </span>
                        <span {...stylex.props(styles.doorBadges)}>
                          {preview && <Badge tone="accent">Preview</Badge>}
                          <Badge>{KIND_LABEL[entry.kind]}</Badge>
                        </span>
                      </div>
                      <h3 {...stylex.props(styles.doorTitle)}>{entry.title}</h3>
                      <p {...stylex.props(styles.doorSummary)}>{entry.summary}</p>
                      {primaryApi && <span {...stylex.props(styles.doorApi)}>{primaryApi}</span>}
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
