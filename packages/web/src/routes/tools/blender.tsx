import * as stylex from "@stylexjs/stylex";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { GITHUB_URL } from "@/lib/config";
import {
  Article,
  ArticleSection,
  BulletList,
  Code,
  Step,
  Steps,
  Strong,
  Tip,
} from "@/ui/patterns/Article";
import { CommandBar } from "@/ui/patterns/InstallActions";
import { layout } from "@/ui/patterns/layout";
import { PageHeader } from "@/ui/patterns/PageHeader";
import { AnchorButton, Badge, type TabItem, Tabs, TextAnchor, TextLink } from "@/ui/primitives";
import { color, space, text } from "@/ui/tokens.stylex";

const REPO_INDEX_URL = "https://dl.textures.gg/tgg-blender/index.json";
const REPO_GITHUB_URL = `${GITHUB_URL}/tgg-blender`;
const RELEASES_URL = `${REPO_GITHUB_URL}/releases`;
const CLI_INSTALL_CMD =
  "blender --command extension install-file -r user_default -e tgg_hsd_blender-*.zip";

type InstallTab = "repo" | "zip";

export const Route = createFileRoute("/tools/blender")({
  head: () => ({
    meta: [
      { title: "tgg-blender - Blender extension for Melee .dat & live hot-reload - textures.gg" },
      {
        name: "description",
        content:
          "MIT-licensed Blender 4.2+ / 5.x extension for importing, rigging, verifying (MEP-1), and live hot-reloading Super Smash Bros. Melee .dat fighters and stages into tgg-melee.",
      },
    ],
  }),
  component: BlenderToolPage,
});

const styles = stylex.create({
  page: { display: "flex", flexDirection: "column", gap: space.xl },
  back: { fontSize: text.sm, color: color.muted },
  headerActions: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  badges: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  tabPanel: { display: "flex", flexDirection: "column", gap: space.md, paddingTop: space.xs },
});

function BlenderToolPage() {
  const [installTab, setInstallTab] = useState<InstallTab>("repo");

  const installTabs: TabItem<InstallTab>[] = [
    {
      value: "repo",
      label: "Blender Extensions (recommended)",
      panel: (
        <div {...stylex.props(styles.tabPanel)}>
          <p>
            Add the remote extension repository once so Blender picks the right build for your
            platform (<Code>linux-x64</Code>, <Code>macos-arm64</Code>, or <Code>windows-x64</Code>)
            and checks for updates automatically.
          </p>
          <CommandBar command={REPO_INDEX_URL} surface="surface" />
          <Steps>
            <Step number={1}>
              <p>
                In Blender 4.2+ or 5.x, open{" "}
                <Strong>
                  Edit → Preferences → Get Extensions → Repositories → + → Add Remote Repository
                </Strong>
                .
              </p>
            </Step>
            <Step number={2}>
              <p>
                Paste <Code>{REPO_INDEX_URL}</Code> into the <Strong>URL</Strong> field (enable{" "}
                <Strong>Check for Updates on Startup</Strong> if you want automatic updates).
              </p>
            </Step>
            <Step number={3}>
              <p>
                Search for <Strong>Melee HSD</Strong>, click <Strong>Install</Strong>, then open the
                3D Viewport sidebar (<Code>N</Code>) → <Strong>Melee HSD</Strong>.
              </p>
            </Step>
          </Steps>
        </div>
      ),
    },
    {
      value: "zip",
      label: "Manual .zip install",
      panel: (
        <div {...stylex.props(styles.tabPanel)}>
          <p>
            Download the platform archive from{" "}
            <TextAnchor href={RELEASES_URL}>GitHub Releases</TextAnchor>. Each <Code>.zip</Code>{" "}
            bundles the native <Code>tgg-hsd</Code> wheel, offline NTSC 1.02 MEP-1 fingerprint
            table, fighter bone map, and the <Code>tgg.asset-hotreload</Code> Luau mod.
          </p>
          <Steps>
            <Step number={1}>
              <p>
                In Blender, open{" "}
                <Strong>Edit → Preferences → Get Extensions → Install from Disk…</Strong> and select
                the downloaded <Code>.zip</Code>.
              </p>
            </Step>
            <Step number={2}>
              <p>Or install from your terminal:</p>
              <CommandBar command={CLI_INSTALL_CMD} surface="surface" />
            </Step>
          </Steps>
        </div>
      ),
    },
  ];

  return (
    <div {...stylex.props(layout.container, layout.page, styles.page)}>
      <div {...stylex.props(styles.back)}>
        <TextLink to="/tools">← All tools</TextLink>
      </div>

      <PageHeader
        title="tgg-blender"
        description="Edit Super Smash Bros. Melee .dat fighters and stages directly in Blender, verify MEP-1 cosmetic safety offline, and hot-reload straight into a running tgg-melee match."
        actions={
          <div {...stylex.props(styles.headerActions)}>
            <AnchorButton href={RELEASES_URL} variant="primary">
              GitHub Releases
            </AnchorButton>
            <AnchorButton href={REPO_GITHUB_URL} variant="secondary">
              Source code
            </AnchorButton>
          </div>
        }
      />

      <div {...stylex.props(styles.badges)}>
        <Badge tone="accent">MIT licensed</Badge>
        <Badge>Blender 4.2+ / 5.x</Badge>
        <Badge>Windows · macOS · Linux</Badge>
        <Badge>Works offline</Badge>
      </div>

      <div {...stylex.props(layout.narrow)}>
        <Article>
          <ArticleSection id="install" title="Install">
            <Tabs<InstallTab>
              label="Installation method"
              value={installTab}
              onValueChange={setInstallTab}
              items={installTabs}
            />
          </ArticleSection>

          <ArticleSection id="hot-reload" title="Live hot-reload in tgg-melee">
            <p>
              Edit textures, materials, or 3D geometry in Blender and watch the fighter update
              in-place inside a running 60fps <Code>tgg-melee</Code> 1.1.0+ match — same pose, same
              camera, zero restart, even while paused.
            </p>
            <Steps>
              <Step number={1}>
                <p>
                  Install the <Code>tgg.asset-hotreload</Code> Luau mod by clicking{" "}
                  <Strong>Install Luau Mod to tgg-melee</Strong> in Step 5 of the{" "}
                  <Strong>Melee HSD</Strong> sidebar (or install it from the mod catalog).
                </p>
              </Step>
              <Step number={2}>
                <p>
                  Launch <Code>tgg-melee</Code> (via the{" "}
                  <TextLink to="/download">textures.gg app</TextLink> or standalone) and open{" "}
                  <Strong>Asset Preview → Launch Preview</Strong> on the main menu.
                </p>
              </Step>
              <Step number={3}>
                <p>
                  Import any fighter (<Code>Pl*.dat</Code>) or stage (<Code>Gr*.dat</Code>) in
                  Blender, make your edits, and click <Strong>Push to tgg-melee</Strong>.
                </p>
              </Step>
              <Step number={4}>
                <p>
                  Toggle <Strong>Auto on Save</Strong> to push automatically every time you press{" "}
                  <Code>Ctrl+S</Code>. Staged files are cleaned up automatically when Blender
                  closes.
                </p>
              </Step>
            </Steps>
            <Tip>
              Live hot-reload runs strictly offline for authoring and previewing. Online netplay
              stays locked to verified cosmetic packs.
            </Tip>
          </ArticleSection>

          <ArticleSection id="workflow" title="What's built in">
            <BulletList>
              <li>
                <Strong>Native .dat import & export:</Strong> powered by Rust{" "}
                <TextAnchor href={`${GITHUB_URL}/tgg-hsd`}>tgg-hsd</TextAnchor> — preserves exact
                vanilla <Code>JObj</Code> skeletons, multi-UV sets, dual vertex colors, split
                normals, and multi-bone <Code>POBJ_ENVELOPE</Code> weights with automatic{" "}
                <Code>&gt;10</Code>-envelope splitting and lossless <Code>GX_TRIANGLESTRIP</Code>{" "}
                compression. No DAT Texture Wizard, HSDraw, or ISO patching.
              </li>
              <li>
                <Strong>Human-readable rigs & AutoRig:</Strong> clean-room bone names for all 33
                Melee fighters with live switching between Blender <Code>.L</Code>/<Code>.R</Code>{" "}
                symmetry, Melee decomp names, and raw <Code>JObj</Code> indices — plus Auto-Fit,
                Smart Transfer / Bone Heat / Rigid Bone binding, 4-influence normalization, and
                automatic <Code>MatAnimJoint</Code> eye/expression slot protection.
              </li>
              <li>
                <Strong>Materials, GX textures & Animation QA:</Strong> plain-English{" "}
                <Code>MObj</Code> presets (<Code>Std</Code>, <Code>Matte</Code>, <Code>Metal</Code>,{" "}
                <Code>Unlit</Code>, <Code>XLU</Code>), GX format and max-dimension caps with live KB
                estimates, a toggleable GX viewport shader, and direct <Code>PlXxAJ.dat</Code>{" "}
                animation playback (<Code>Wait1</Code>, <Code>Run</Code>, aerials) right on your
                rig.
              </li>
              <li>
                <Strong>Offline MEP-1 Pre-Flight & 1-click pack export:</Strong> verifies cosmetic
                safety (netplay / desync-safe) and orthogonal GameCube hardware tiers (
                <Code>Console-Ready</Code> / <Code>Console-Tight</Code> /{" "}
                <Code>Slippi / PC Only</Code>) offline against the bundled NTSC 1.02 fingerprint
                table, and exports ready-to-share <Code>mep.asset-pack/1</Code> <Code>.zip</Code>{" "}
                patches you can share directly on <TextLink to="/upload">textures.gg</TextLink>.
              </li>
            </BulletList>
          </ArticleSection>

          <Tip>
            tgg-blender ships no copyrighted game assets. Bring your own clean Super Smash Bros.
            Melee NTSC 1.02 ISO.
          </Tip>
        </Article>
      </div>
    </div>
  );
}
