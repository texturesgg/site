import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { api } from "@/lib/api";
import { CreatorCard } from "@/ui/patterns/CreatorCard";
import { DecemberEvents } from "@/ui/patterns/DecemberEvents";
import { layout } from "@/ui/patterns/layout";
import { PackRail, Rail } from "@/ui/patterns/PackRail";
import { PageHeader } from "@/ui/patterns/PageHeader";
import { SetGrid } from "@/ui/patterns/SetCard";
import { ButtonLink, SearchField, TextLink } from "@/ui/primitives";
import { shared } from "@/ui/primitives/shared";
import { color, font, radius, space, text, tracking } from "@/ui/tokens.stylex";

const RAIL_SIZE = "8";

/** A request's value, or undefined (logged) when it fails. */
async function settled<T>(request: Promise<T>): Promise<T | undefined> {
  try {
    return await request;
  } catch (error: unknown) {
    console.warn("A home page section is unavailable", error);
    return undefined;
  }
}

export const Route = createFileRoute("/")({
  // The games are the page; the counts and rails are extras, so one that
  // fails is left out instead of taking the page down.
  loader: async () => {
    const [games, stats, trending, newest, favorites, creators, sets, registryMods] =
      await Promise.all([
        parseResponse(api.games.$get()),
        settled(parseResponse(api.stats.$get())),
        settled(parseResponse(api.packs.$get({ query: { pageSize: RAIL_SIZE, sortBy: "hot" } }))),
        settled(
          parseResponse(api.packs.$get({ query: { pageSize: RAIL_SIZE, sortBy: "newest" } }))
        ),
        settled(parseResponse(api.packs.$get({ query: { pageSize: RAIL_SIZE, sortBy: "top" } }))),
        settled(parseResponse(api.users["top-creators"].$get({ query: {} }))),
        settled(parseResponse(api.registry.sets.$get())),
        settled(parseResponse(api.registry.mods.$get({ query: { pageSize: "100" } }))),
      ]);
    return {
      stats,
      // Largest catalog first; it is the default destination for search and "See all".
      games: [...games].sort((a, b) => b.packCount - a.packCount),
      trending: trending?.items ?? [],
      newest: newest?.items ?? [],
      favorites: favorites?.items ?? [],
      creators: creators ?? [],
      sets: sets ?? [],
      registryMods: registryMods?.items ?? [],
      modCount: registryMods?.total ?? 0,
    };
  },
  head: () => ({
    meta: [
      {
        title: "textures.gg - Melee Textures, Custom Skins & Code Mods",
      },
      {
        name: "description",
        content:
          "Browse Super Smash Bros. Melee texture packs, custom skins, and Luau/C code mods for tgg-melee. Free downloads and community uploads.",
      },
    ],
  }),
  pendingComponent: HomeSkeleton,
  component: HomePage,
});

// ─── Styles ─────────────────────────────────────────────────────

const WIDE = "@media (min-width: 768px)";

const styles = stylex.create({
  page: {
    display: "flex",
    flexDirection: "column",
    gap: { default: space.xxl, [WIDE]: space.xxxl },
  },
  // Browsing rows sit closer together than page sections so they read as one group.
  rails: { display: "flex", flexDirection: "column", gap: space.xl },
  heroBody: { display: "flex", flexDirection: "column", gap: space.sm },
  heroActions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  search: { maxWidth: "640px" },
  stats: { margin: 0, fontSize: text.md, color: color.muted },
  statValue: { fontFamily: font.mono, color: color.text },
  section: { display: "flex", flexDirection: "column", gap: space.lg },
  gameMeta: { fontFamily: font.mono, fontSize: text.md, fontWeight: 400, color: color.muted },
  group: { display: "flex", flexDirection: "column", gap: space.sm },
  sectionTitle: {
    margin: 0,
    fontSize: { default: text.h3, [WIDE]: text.h2 },
    fontWeight: 800,
    letterSpacing: tracking.tight,
  },
  railHead: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  games: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
    gap: space.sm,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  gameCard: {
    display: "flex",
    flexDirection: "column",
    gap: space.xxs,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
    backgroundColor: { default: color.surface, ":hover": color.raise },
    color: color.text,
    textDecoration: "none",
    fontSize: text.lg,
    fontWeight: 700,
  },
  actionsGrid: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", [WIDE]: "repeat(2, minmax(0, 1fr))" },
    gap: space.sm,
  },
  actionCard: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
    padding: { default: space.md, [WIDE]: space.lg },
    borderRadius: radius.lg,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  actionTitle: { margin: 0, fontSize: text.xl, fontWeight: 800, letterSpacing: tracking.tight },
  actionBody: { margin: 0, fontSize: text.md, lineHeight: 1.5, color: color.muted },
  actionLinks: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.md,
    marginTop: "auto",
  },
  skeleton: { borderRadius: radius.lg, backgroundColor: color.surface },
  skeletonHero: { height: "280px" },
  skeletonRails: { height: "360px" },
});

// ─── Page ───────────────────────────────────────────────────────

function HomePage() {
  const { stats, games, trending, newest, favorites, creators, sets, registryMods, modCount } =
    Route.useLoaderData();
  const primary = games[0];
  const gameNames = games.map((game) => game.name);

  const modIcons = new Map<string, string>();
  const modNames = new Map<string, string>();
  for (const mod of registryMods) {
    modNames.set(mod.id, mod.name);
    if (mod.icon?.url) modIcons.set(mod.id, mod.icon.url);
  }

  return (
    <div {...stylex.props(layout.container, layout.page, styles.page)}>
      <PageHeader
        title="Textures, skins, and code mods"
        description={`Community texture packs, custom skins, and Luau/C code mods for ${listNames(gameNames)}.`}
      >
        <div {...stylex.props(styles.heroBody)}>
          {primary && <HomeSearch gameSlug={primary.slug} gameName={primary.name} />}
          <div {...stylex.props(styles.heroActions)}>
            <ButtonLink to="/download" variant="primary">
              Get app &amp; tgg-melee
            </ButtonLink>
            <ButtonLink to="/tools/blender" variant="secondary">
              tgg-blender
            </ButtonLink>
            {primary && (
              <ButtonLink
                to="/games/$slug/mods"
                params={{ slug: primary.slug }}
                variant="secondary"
              >
                Browse mods
              </ButtonLink>
            )}
          </div>
          {stats && (
            <p {...stylex.props(styles.stats)}>
              <span {...stylex.props(styles.statValue)}>
                {stats.packCount.toLocaleString("en-US")}
              </span>{" "}
              packs ·{" "}
              <span {...stylex.props(styles.statValue)}>
                {stats.creatorCount.toLocaleString("en-US")}
              </span>{" "}
              creators
              {modCount > 0 && (
                <>
                  {" · "}
                  <span {...stylex.props(styles.statValue)}>
                    {modCount.toLocaleString("en-US")}
                  </span>{" "}
                  code mods
                </>
              )}
            </p>
          )}
        </div>
      </PageHeader>

      <DecemberEvents />

      {primary && sets.length > 0 && (
        <section aria-labelledby="sets-heading" {...stylex.props(styles.group)}>
          <div {...stylex.props(styles.railHead)}>
            <h2 id="sets-heading" {...stylex.props(styles.sectionTitle)}>
              Starter mod sets
            </h2>
            <ButtonLink
              to="/games/$slug/mods"
              params={{ slug: primary.slug }}
              variant="text"
              aria-label="See all code mods"
            >
              See all mods
            </ButtonLink>
          </div>
          <SetGrid sets={sets} game={primary.slug} icons={modIcons} names={modNames} />
        </section>
      )}

      {/* A game picker only earns its space once there is more than one game. */}
      {games.length > 1 && (
        <section aria-labelledby="games-heading" {...stylex.props(styles.section)}>
          <h2 id="games-heading" {...stylex.props(styles.sectionTitle)}>
            Games
          </h2>
          <ul {...stylex.props(styles.games)}>
            {games.map((game) => (
              <li key={game.id}>
                <Link
                  to="/games/$slug"
                  params={{ slug: game.slug }}
                  {...stylex.props(styles.gameCard, shared.focusRing)}
                >
                  {game.name}
                  <span {...stylex.props(styles.gameMeta)}>
                    {game.packCount.toLocaleString("en-US")} packs
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {primary && (
        <div {...stylex.props(styles.rails)}>
          {trending.length > 0 && (
            <section aria-labelledby="trending-heading" {...stylex.props(styles.group)}>
              <RailHead
                id="trending-heading"
                title="Trending"
                link={{ slug: primary.slug, sort: undefined }}
                label="See all trending packs"
              />
              <PackRail packs={trending} label="Trending" />
            </section>
          )}
          {newest.length > 0 && (
            <section aria-labelledby="new-heading" {...stylex.props(styles.group)}>
              <RailHead
                id="new-heading"
                title="New uploads"
                link={{ slug: primary.slug, sort: "new" }}
                label="See all new uploads"
              />
              <PackRail packs={newest} label="New uploads" />
            </section>
          )}
          {favorites.length > 0 && (
            <section aria-labelledby="favorites-heading" {...stylex.props(styles.group)}>
              <RailHead
                id="favorites-heading"
                title="All-time favorites"
                link={{ slug: primary.slug, sort: "top" }}
                label="See the most liked packs"
              />
              <PackRail packs={favorites} label="All-time favorites" />
            </section>
          )}
          {creators.length > 0 && (
            <section aria-labelledby="creators-heading" {...stylex.props(styles.group)}>
              <h2 id="creators-heading" {...stylex.props(styles.sectionTitle)}>
                Creators
              </h2>
              <Rail items={creators} label="Creators" itemKey={(creator) => creator.id}>
                {(creator) => <CreatorCard creator={creator} />}
              </Rail>
            </section>
          )}
        </div>
      )}

      <section aria-labelledby="play-build-heading" {...stylex.props(styles.group)}>
        <h2 id="play-build-heading" {...stylex.props(styles.sectionTitle)}>
          Play &amp; build
        </h2>
        <div {...stylex.props(styles.actionsGrid)}>
          <article {...stylex.props(styles.actionCard)}>
            <h3 {...stylex.props(styles.actionTitle)}>Desktop app &amp; tgg-melee</h3>
            <p {...stylex.props(styles.actionBody)}>
              Put custom skins into Slippi, or launch tgg-melee with competitive rules, training
              drills, and rollback netplay.
            </p>
            <div {...stylex.props(styles.actionLinks)}>
              <ButtonLink to="/download" variant="secondary">
                Download the app
              </ButtonLink>
              <TextLink to="/guides">Install guides</TextLink>
            </div>
          </article>
          <article {...stylex.props(styles.actionCard)}>
            <h3 {...stylex.props(styles.actionTitle)}>tgg-blender</h3>
            <p {...stylex.props(styles.actionBody)}>
              Open, edit, and export Melee .dat fighters and stages in Blender with MEP-1
              cosmetic-safety checks and live hot-reload.
            </p>
            <div {...stylex.props(styles.actionLinks)}>
              <ButtonLink to="/tools/blender" variant="secondary">
                Get tgg-blender
              </ButtonLink>
              <TextLink to="/tools">All tools</TextLink>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}

function RailHead({
  id,
  title,
  link,
  label,
}: {
  id: string;
  title: string;
  link: { slug: string; sort: "new" | "top" | undefined };
  label: string;
}) {
  return (
    <div {...stylex.props(styles.railHead)}>
      <h2 id={id} {...stylex.props(styles.sectionTitle)}>
        {title}
      </h2>
      <ButtonLink
        to="/games/$slug"
        params={{ slug: link.slug }}
        search={{ sort: link.sort }}
        variant="text"
        aria-label={label}
      >
        See all
      </ButtonLink>
    </div>
  );
}

/** Search starts in the main game's Explore; cross-game search comes with a second game. */
function HomeSearch({ gameSlug, gameName }: { gameSlug: string; gameName: string }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  return (
    <search {...stylex.props(styles.search)}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          navigate({
            to: "/games/$slug",
            params: { slug: gameSlug },
            search: { q: query.trim() || undefined },
          });
        }}
      >
        <SearchField
          label={`Search ${gameName} packs`}
          placeholder="Search by pack name or description"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
      </form>
    </search>
  );
}

function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "your favorite games";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function HomeSkeleton() {
  return (
    <div aria-hidden="true" {...stylex.props(layout.container, layout.page, styles.page)}>
      <div {...stylex.props(styles.skeleton, styles.skeletonHero)} />
      <div {...stylex.props(styles.skeleton, styles.skeletonRails)} />
    </div>
  );
}
