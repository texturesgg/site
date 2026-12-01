import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PRIMARY_GAME_SLUG } from "@vgskins/shared";
import {
  ADVENT_DAYS,
  getAdventDay,
  isDayUnlocked,
  isDayVisible,
  KIND_LABEL,
} from "@/content/advent-2026/days";
import { useAuth } from "@/contexts/auth-context";
import { appLinks } from "@/lib/app-links";
import { requireFeatureFlag } from "@/lib/feature-flags";
import { InstallActions } from "@/ui/patterns/InstallActions";
import { layout } from "@/ui/patterns/layout";
import { Markdown } from "@/ui/patterns/Markdown";
import { PageHeader } from "@/ui/patterns/PageHeader";
import { Badge, TextLink } from "@/ui/primitives";
import { color, font, motion, radius, space, text, tracking } from "@/ui/tokens.stylex";

export const Route = createFileRoute("/advent-2026/$day")({
  loader: async ({ context, params }) => {
    await requireFeatureFlag(context.queryClient, "codeMods");
    const entry = getAdventDay(params.day);
    if (!entry) throw notFound();
    return { entry };
  },
  head: ({ loaderData }) => {
    const entry = loaderData?.entry;
    if (!entry) return {};
    if (!entry.published || !isDayUnlocked(entry)) {
      return {
        meta: [
          { title: `Day ${entry.day} - Advent of Mods 2026 - textures.gg` },
          {
            name: "description",
            content: `Day ${entry.day} of Advent of Mods 2026 opens on ${entry.dateLabel}.`,
          },
        ],
      };
    }
    return {
      meta: [
        { title: `Day ${entry.day}: ${entry.title} - Advent of Mods 2026 - textures.gg` },
        { name: "description", content: entry.summary },
      ],
    };
  },
  component: AdventDayPage,
});

const WIDE = "@media (min-width: 960px)";

const styles = stylex.create({
  page: { display: "flex", flexDirection: "column", gap: space.xl },
  breadcrumb: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
    fontSize: text.sm,
    color: color.muted,
  },
  eyebrow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
    marginBottom: space.xs,
    fontFamily: font.mono,
    fontSize: text.xs,
    color: color.muted,
  },
  columns: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", [WIDE]: "minmax(0, 1fr) 320px" },
    gap: space.xl,
    alignItems: "start",
  },
  main: { display: "flex", flexDirection: "column", gap: space.xl, minWidth: 0 },
  sidebar: {
    display: "flex",
    flexDirection: "column",
    gap: space.md,
    position: { default: "static", [WIDE]: "sticky" },
    top: { default: "auto", [WIDE]: "88px" },
  },
  panel: {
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
  panelTitle: {
    margin: 0,
    fontSize: text.lg,
    fontWeight: 700,
    letterSpacing: tracking.tight,
  },
  panelText: { margin: 0, fontSize: text.sm, lineHeight: 1.5, color: color.muted },
  panelLinks: { display: "flex", flexDirection: "column", gap: space.xs, fontSize: text.sm },
  videoWrap: {
    overflow: "hidden",
    borderRadius: radius.lg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  video: { display: "block", width: "100%", height: "auto" },
  sectionHeading: {
    margin: 0,
    fontSize: text.h3,
    fontWeight: 800,
    letterSpacing: tracking.tight,
  },
  remixCard: {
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
  remixList: {
    margin: 0,
    paddingLeft: space.lg,
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
    fontSize: text.md,
    lineHeight: 1.55,
  },
  apiList: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
  },
  apiLink: {
    display: "block",
    paddingBlock: space.xs,
    paddingInline: space.sm,
    borderRadius: radius.sm,
    backgroundColor: { default: color.bg, ":hover": color.raise },
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
    fontFamily: font.mono,
    fontSize: text.xs,
    color: color.accentText,
    textDecoration: "none",
    transition: `background-color ${motion.fast} ${motion.easing}`,
  },
  pager: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingTop: space.lg,
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: color.line,
    fontSize: text.sm,
  },
  lockedBox: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    maxWidth: "560px",
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
  },
});

function AdventDayPage() {
  const { entry } = Route.useLoaderData();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const nowMs = Date.now();

  if (!isDayVisible(entry, { nowMs, isAdmin })) {
    return (
      <div {...stylex.props(layout.container, layout.page, styles.page)}>
        <nav aria-label="Breadcrumb" {...stylex.props(styles.breadcrumb)}>
          <TextLink to="/advent-2026">Advent of Mods 2026</TextLink>
          <span aria-hidden="true">/</span>
          <span>Day {entry.day}</span>
        </nav>

        <div {...stylex.props(styles.lockedBox)}>
          <h1 {...stylex.props(styles.sectionHeading)}>
            Day {entry.day} opens on {entry.dateLabel}
          </h1>
          <p {...stylex.props(styles.panelText)}>
            A new Luau mod and guide unlocks every day from Dec 1 through Dec 25 at midnight
            Pacific.
          </p>
          <div {...stylex.props(styles.breadcrumb)}>
            <TextLink to="/advent-2026">Back to the calendar</TextLink>
            <span aria-hidden="true">·</span>
            <TextLink to="/docs/mods">Read the mod docs</TextLink>
          </div>
        </div>
      </div>
    );
  }

  const preview = !isDayUnlocked(entry, nowMs);
  const prev = entry.day > 1 ? ADVENT_DAYS[entry.day - 2] : null;
  const next = entry.day < 25 ? ADVENT_DAYS[entry.day] : null;
  const prevVisible = prev && isDayVisible(prev, { nowMs, isAdmin }) ? prev : null;
  const nextVisible = next && isDayVisible(next, { nowMs, isAdmin }) ? next : null;

  return (
    <div {...stylex.props(layout.container, layout.page, styles.page)}>
      <nav aria-label="Breadcrumb" {...stylex.props(styles.breadcrumb)}>
        <TextLink to="/advent-2026">Advent of Mods 2026</TextLink>
        <span aria-hidden="true">/</span>
        <span>Day {entry.day}</span>
      </nav>

      <div>
        <div {...stylex.props(styles.eyebrow)}>
          <span>
            Day {entry.day} of 25 · {entry.dateLabel}
          </span>
          <Badge>{KIND_LABEL[entry.kind]}</Badge>
          <Badge>{entry.loc} lines of Luau</Badge>
          {preview && <Badge tone="accent">Admin preview</Badge>}
        </div>
        <PageHeader title={entry.title} description={entry.summary} />
      </div>

      <div {...stylex.props(styles.columns)}>
        <article {...stylex.props(styles.main)}>
          {entry.clipUrl && (
            <div {...stylex.props(styles.videoWrap)}>
              <video
                src={entry.clipUrl}
                autoPlay
                loop
                muted
                playsInline
                controls
                {...stylex.props(styles.video)}
              />
            </div>
          )}

          <Markdown>{entry.guide}</Markdown>

          <section aria-labelledby="remix-ideas" {...stylex.props(styles.remixCard)}>
            <h2 id="remix-ideas" {...stylex.props(styles.sectionHeading)}>
              Remix ideas
            </h2>
            <ul {...stylex.props(styles.remixList)}>
              {entry.remixIdeas.map((idea) => (
                <li key={idea}>{idea}</li>
              ))}
            </ul>
            {entry.day <= 18 && (
              <p {...stylex.props(styles.panelText)}>
                Fork one of these ideas and publish it on textures.gg before Dec 18 to enter the{" "}
                <TextLink to="/competition">$500 mod competition</TextLink>.
              </p>
            )}
          </section>

          <nav aria-label="Adjacent days" {...stylex.props(styles.pager)}>
            <div>
              {prevVisible ? (
                <TextLink to="/advent-2026/$day" params={{ day: String(prevVisible.day) }}>
                  ← Day {prevVisible.day}: {prevVisible.title}
                </TextLink>
              ) : (
                <TextLink to="/advent-2026">← All 25 days</TextLink>
              )}
            </div>
            <div>
              {nextVisible && (
                <TextLink to="/advent-2026/$day" params={{ day: String(nextVisible.day) }}>
                  Day {nextVisible.day}: {nextVisible.title} →
                </TextLink>
              )}
            </div>
          </nav>
        </article>

        <aside {...stylex.props(styles.sidebar)}>
          <div {...stylex.props(styles.panel)}>
            <h2 {...stylex.props(styles.panelTitle)}>Play this mod</h2>
            <p {...stylex.props(styles.panelText)}>
              {entry.kind === "display"
                ? "Display only: stack it onto Competitive or any online queue without splitting matchmaking."
                : "Gameplay mod: install it on its own or subscribe to the rolling Advent set to match into today's queue."}
            </p>
            <InstallActions
              href={appLinks.mod(entry.modId)}
              label={`Install ${entry.title} in the textures.gg app`}
              command={`tgg mod install ${entry.modId}`}
              fullWidth
            />
            <div {...stylex.props(styles.panelLinks)}>
              <TextLink
                to="/games/$slug/mods/$modId"
                params={{ slug: PRIMARY_GAME_SLUG, modId: entry.modId }}
              >
                Open mod page
              </TextLink>
              <TextLink
                to="/games/$slug/mods/$modId/source"
                params={{ slug: PRIMARY_GAME_SLUG, modId: entry.modId }}
              >
                Read full source on textures.gg
              </TextLink>
              {entry.kind !== "display" && (
                <TextLink
                  to="/games/$slug/sets/$setName"
                  params={{ slug: PRIMARY_GAME_SLUG, setName: "advent-2026" }}
                >
                  Rolling Advent queue set
                </TextLink>
              )}
            </div>
          </div>

          <div {...stylex.props(styles.panel)}>
            <h2 {...stylex.props(styles.panelTitle)}>APIs in this guide</h2>
            <ul {...stylex.props(styles.apiList)}>
              {entry.apis.map((apiRef) => (
                <li key={apiRef.label}>
                  <Link to={apiRef.href} {...stylex.props(styles.apiLink)}>
                    {apiRef.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
