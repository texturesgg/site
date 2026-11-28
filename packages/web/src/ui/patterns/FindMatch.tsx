import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PRIMARY_GAME_SLUG } from "@vgskins/shared";
import { type MeetQueueEntry, MeetQueuesResponse, meetModeLabel } from "@vgskins/shared/meet";
import { MEET_URL } from "@/lib/config";
import { shared } from "../primitives/shared";
import { color, font, radius, space, text } from "../tokens.stylex";

/** How often the list refreshes; the meeting point caches it for 10 seconds. */
const REFRESH_MS = 15_000;
/** The most queues shown. */
const SHOWN = 6;

const styles = stylex.create({
  section: { display: "flex", flexDirection: "column", gap: space.md },
  heading: { margin: 0, fontSize: text.h3, fontWeight: 800 },
  list: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
    padding: 0,
    listStyle: "none",
    borderRadius: radius.lg,
    backgroundColor: color.surface,
  },
  row: {
    display: "flex",
    alignItems: "center",
    gap: space.md,
    padding: `${space.sm} ${space.lg}`,
    borderTopWidth: { default: "1px", ":first-child": 0 },
    borderTopStyle: "solid",
    borderTopColor: color.line,
  },
  label: { fontSize: text.lg, fontWeight: 700 },
  setLink: {
    color: color.text,
    textDecoration: { default: "none", ":hover": "underline" },
    borderRadius: radius.sm,
  },
  mode: { fontSize: text.sm, color: color.muted, whiteSpace: "nowrap" },
  searching: {
    marginLeft: "auto",
    display: "flex",
    alignItems: "center",
    gap: space.xs,
    fontFamily: font.mono,
    fontSize: text.sm,
    whiteSpace: "nowrap",
  },
  nobody: { color: color.muted },
  dot: {
    width: "8px",
    height: "8px",
    borderRadius: radius.pill,
    backgroundColor: color.success,
    flexShrink: 0,
  },
  quiet: {
    margin: 0,
    display: "flex",
    alignItems: "center",
    gap: space.xs,
    fontSize: text.sm,
    color: color.muted,
  },
  quietDot: {
    width: "8px",
    height: "8px",
    borderRadius: radius.pill,
    backgroundColor: color.lineStrong,
    flexShrink: 0,
  },
  how: { margin: 0, fontSize: text.sm, color: color.muted },
});

async function fetchQueues(): Promise<MeetQueueEntry[]> {
  const response = await fetch(`${MEET_URL}/v1/queues?limit=${SHOWN}`);
  if (!response.ok) throw new Error(`The queue list answered ${response.status}`);
  return MeetQueuesResponse.parse(await response.json()).queues;
}

function queueCounts(queue: MeetQueueEntry): string {
  if (queue.searching > 0 && queue.playing > 0) {
    return `${queue.searching} searching · ${queue.playing} playing`;
  }
  if (queue.playing > 0) {
    return `${queue.playing} playing`;
  }
  return `${queue.searching} searching`;
}

/**
 * The game's matchmaking queues: the standing ones (Competitive) always, then
 * any others someone is searching or playing in. One quiet line when there are
 * none, nothing when the list can't load.
 */
export function FindMatch() {
  const { data } = useQuery({
    queryKey: ["meet", "queues"],
    queryFn: fetchQueues,
    refetchInterval: REFRESH_MS,
    retry: false,
  });
  if (!data) return null;
  const queues = data.filter(
    (queue) => queue.kind === "standing" || queue.searching > 0 || queue.playing > 0
  );

  if (queues.length === 0) {
    return (
      <p {...stylex.props(styles.quiet)}>
        <span {...stylex.props(styles.quietDot)} aria-hidden="true" />
        No one is searching for a match right now.
      </p>
    );
  }
  return (
    <section {...stylex.props(styles.section)} aria-labelledby="find-match">
      <h2 id="find-match" {...stylex.props(styles.heading)}>
        Find a match
      </h2>
      <ul {...stylex.props(styles.list)}>
        {queues.map((queue) => {
          const active = queue.searching > 0 || queue.playing > 0;
          return (
            <li key={`${queue.mode} ${queue.label}`} {...stylex.props(styles.row)}>
              {queue.set ? (
                <Link
                  to="/games/$slug/sets/$setName"
                  params={{ slug: PRIMARY_GAME_SLUG, setName: queue.set }}
                  {...stylex.props(styles.label, styles.setLink, shared.focusRing)}
                >
                  {queue.label}
                </Link>
              ) : (
                <span {...stylex.props(styles.label)}>{queue.label}</span>
              )}
              <span {...stylex.props(styles.mode)}>
                {queue.mode_label ?? meetModeLabel(queue.mode)}
              </span>
              <span {...stylex.props(styles.searching, !active && styles.nobody)}>
                <span {...stylex.props(active ? styles.dot : styles.quietDot)} aria-hidden="true" />
                {queueCounts(queue)}
              </span>
            </li>
          );
        })}
      </ul>
      <p {...stylex.props(styles.how)}>In the game, open Online and pick Find a match.</p>
    </section>
  );
}
