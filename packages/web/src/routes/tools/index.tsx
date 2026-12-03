import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";
import { GITHUB_URL } from "@/lib/config";
import { useFeatureFlag } from "@/lib/feature-flags";
import { layout } from "@/ui/patterns/layout";
import { PageHeader } from "@/ui/patterns/PageHeader";
import { AnchorButton, Badge, ButtonLink, TextAnchor, TextLink } from "@/ui/primitives";
import { color, font, radius, space, text, tracking } from "@/ui/tokens.stylex";

const WIDE = "@media (min-width: 768px)";

const LIBRARIES = [
  {
    name: "tgg-hsd",
    badges: ["MIT", "Rust · C99 · Python · WASM"],
    summary:
      "Parser, block graph, mesh/envelope builder, and serializer for GameCube HAL DAT (.dat) files.",
    href: `${GITHUB_URL}/tgg-hsd`,
  },
  {
    name: "gx-texture",
    badges: ["MIT", "Rust"],
    summary: "Standalone GameCube GX texture codec (CMPR, CI8, CI4, RGB5A3, RGBA8, I4/I8/IA4/IA8).",
    href: `${GITHUB_URL}/gx-texture`,
  },
  {
    name: "melee-pack",
    badges: ["MIT", "MEP-1"],
    summary:
      "Melee asset pack format (pack.json, RFC 8878 Zstd raw-prefix patches) and offline cosmetic-safety verification.",
    href: `${GITHUB_URL}/melee-pack`,
  },
  {
    name: "melee-status",
    badges: ["MIT", "MEP-2"],
    summary:
      "Read-only local game status stream (NDJSON over Unix socket or loopback TCP) with C/C++ ABI and OBS bridge.",
    href: `${GITHUB_URL}/melee-status`,
  },
] as const;

export const Route = createFileRoute("/tools/")({
  head: () => ({
    meta: [
      { title: "Tools - textures.gg" },
      {
        name: "description",
        content:
          "Open-source tools, install guides, and libraries for creating and playing Super Smash Bros. Melee skins and mods.",
      },
    ],
  }),
  component: ToolsIndex,
});

const styles = stylex.create({
  page: { display: "flex", flexDirection: "column", gap: space.xxl },
  section: { display: "flex", flexDirection: "column", gap: space.md },
  sectionTitle: {
    margin: 0,
    fontSize: text.h3,
    fontWeight: 800,
    letterSpacing: tracking.tight,
    color: color.text,
  },
  sectionDesc: { margin: 0, fontSize: text.md, color: color.muted, maxWidth: "64ch" },
  grid: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", [WIDE]: "repeat(2, minmax(0, 1fr))" },
    gap: space.lg,
  },
  card: {
    display: "flex",
    flexDirection: "column",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
  },
  cardTop: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
  },
  cardTitle: {
    margin: 0,
    fontSize: text.h2,
    fontWeight: 800,
    letterSpacing: tracking.tight,
    color: color.text,
  },
  badges: { display: "flex", flexWrap: "wrap", gap: space.xs },
  cardBody: {
    margin: 0,
    fontSize: text.md,
    lineHeight: 1.55,
    color: color.muted,
    flex: "1 1 auto",
  },
  cardActions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.md },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  row: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingBlock: space.md,
    paddingInline: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
  },
  rowText: {
    display: "flex",
    flexDirection: "column",
    gap: space.xxs,
    flex: "1 1 320px",
    minWidth: 0,
  },
  rowHead: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  rowName: {
    fontFamily: font.mono,
    fontSize: text.lg,
    fontWeight: 500,
    color: color.text,
  },
  rowSummary: { margin: 0, fontSize: text.md, lineHeight: 1.5, color: color.muted },
  guideRow: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingBlock: space.md,
    paddingInline: space.lg,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: color.line,
  },
  guideTitle: { fontSize: text.lg, fontWeight: 700, color: color.text },
  guideDesc: { margin: 0, fontSize: text.sm, color: color.muted },
});

function ToolsIndex() {
  const codeMods = useFeatureFlag("codeMods");

  return (
    <div {...stylex.props(layout.container, layout.page, styles.page)}>
      <PageHeader
        title="Tools"
        description="First-party apps, authoring extensions, install guides, and open-source libraries built around textures.gg."
      />

      <section {...stylex.props(styles.section)}>
        <h2 {...stylex.props(styles.sectionTitle)}>Apps & extensions</h2>
        <div {...stylex.props(styles.grid)}>
          <article {...stylex.props(styles.card)}>
            <div {...stylex.props(styles.cardTop)}>
              <h3 {...stylex.props(styles.cardTitle)}>tgg-blender</h3>
              <div {...stylex.props(styles.badges)}>
                <Badge tone="accent">MIT</Badge>
                <Badge>Blender 4.2+ / 5.x</Badge>
              </div>
            </div>
            <p {...stylex.props(styles.cardBody)}>
              Import, rig, preview, and export Melee .dat fighters and stages directly in Blender
              via native Rust tgg-hsd bindings, with offline MEP-1 cosmetic-safety checks and live
              in-game hot-reload into tgg-melee.
            </p>
            <div {...stylex.props(styles.cardActions)}>
              <ButtonLink to="/tools/blender" variant="primary">
                Install & guide
              </ButtonLink>
              <AnchorButton href={`${GITHUB_URL}/tgg-blender`} variant="secondary">
                GitHub
              </AnchorButton>
            </div>
          </article>

          <article {...stylex.props(styles.card)}>
            <div {...stylex.props(styles.cardTop)}>
              <h3 {...stylex.props(styles.cardTitle)}>Desktop app</h3>
              <div {...stylex.props(styles.badges)}>
                <Badge>Windows · macOS · Linux</Badge>
              </div>
            </div>
            <p {...stylex.props(styles.cardBody)}>
              {codeMods
                ? "Install Melee skins into Slippi, download and launch tgg-melee with mod sets, edit textures in 3D, and manage replays from one desktop app."
                : "Browse and install Melee texture packs into your Slippi ISO without manually juggling DAT Texture Wizard or ISO rebuilds."}
            </p>
            <div {...stylex.props(styles.cardActions)}>
              <ButtonLink to="/download" variant="primary">
                Download app
              </ButtonLink>
              <TextLink to="/guides">Install guides</TextLink>
            </div>
          </article>
        </div>
      </section>

      <section {...stylex.props(styles.section)}>
        <h2 {...stylex.props(styles.sectionTitle)}>Guides & references</h2>
        <div {...stylex.props(styles.list)}>
          <div {...stylex.props(styles.guideRow)}>
            <div {...stylex.props(styles.rowText)}>
              <span {...stylex.props(styles.guideTitle)}>Install guides</span>
              <p {...stylex.props(styles.guideDesc)}>
                {codeMods
                  ? "Step-by-step setup for Slippi texture packs, tgg-melee mod sets, and manual DAT Texture Wizard patching."
                  : "Step-by-step setup for installing texture packs with the desktop app or DAT Texture Wizard."}
              </p>
            </div>
            <ButtonLink to="/guides" variant="secondary">
              Open guides
            </ButtonLink>
          </div>
          <div {...stylex.props(styles.guideRow)}>
            <div {...stylex.props(styles.rowText)}>
              <span {...stylex.props(styles.guideTitle)}>Modding API docs</span>
              <p {...stylex.props(styles.guideDesc)}>
                Luau and C API reference, HUD drawing, replay hooks, and file hot-loading for
                tgg-melee mods.
              </p>
            </div>
            <ButtonLink to="/docs/mods" variant="secondary">
              Read docs
            </ButtonLink>
          </div>
        </div>
      </section>

      <section {...stylex.props(styles.section)}>
        <h2 {...stylex.props(styles.sectionTitle)}>Open libraries & specs</h2>
        <p {...stylex.props(styles.sectionDesc)}>
          MIT-licensed foundation crates and open formats that power textures.gg, tgg-blender, and
          tgg-melee. Built to be reused across any Melee tool or port.
        </p>
        <ul {...stylex.props(styles.list)}>
          {LIBRARIES.map((lib) => (
            <li key={lib.name} {...stylex.props(styles.row)}>
              <div {...stylex.props(styles.rowText)}>
                <div {...stylex.props(styles.rowHead)}>
                  <span {...stylex.props(styles.rowName)}>{lib.name}</span>
                  {lib.badges.map((badge) => (
                    <Badge key={badge}>{badge}</Badge>
                  ))}
                </div>
                <p {...stylex.props(styles.rowSummary)}>{lib.summary}</p>
              </div>
              <TextAnchor href={lib.href}>GitHub</TextAnchor>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
