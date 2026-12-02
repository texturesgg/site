import * as stylex from "@stylexjs/stylex";
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { color, font, radius, space, text } from "@/ui/tokens.stylex";

export type ChartPoint = {
  day: string;
  value: number;
  detail?: string;
};

const numberFormat = new Intl.NumberFormat("en-US");
const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function formatDay(day: string): string {
  return dayFormat.format(new Date(`${day}T00:00:00Z`));
}

/** Round `peak` up to a clean 1 / 2 / 5 × 10^n axis ceiling so Y ticks stay readable. */
function niceCeiling(peak: number): number {
  if (peak <= 4) return Math.max(2, Math.ceil(peak));
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const normalized = peak / magnitude;
  if (normalized <= 1.2) return Math.ceil(1.2 * magnitude);
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 2.5) return Math.ceil(2.5 * magnitude);
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

function rollingAverage(points: readonly ChartPoint[], windowSize: number): number[] {
  let sum = 0;
  return points.map((point, index) => {
    sum += point.value;
    if (index >= windowSize) sum -= points[index - windowSize].value;
    const count = Math.min(index + 1, windowSize);
    return sum / count;
  });
}

function xLabelIndices(length: number, compact: boolean): Set<number> {
  if (length <= 7 && !compact) {
    return new Set(Array.from({ length }, (_, i) => i));
  }
  const tickCount = compact ? 3 : length <= 30 ? 5 : 6;
  const indices = new Set<number>([0, length - 1]);
  for (let i = 1; i < tickCount - 1; i++) {
    indices.add(Math.round((i * (length - 1)) / (tickCount - 1)));
  }
  return indices;
}

const styles = stylex.create({
  wrap: {
    display: "flex",
    flexDirection: "column",
    gap: space.sm,
  },
  stage: {
    position: "relative",
    outline: "none",
    borderRadius: radius.md,
    ":focus-visible": {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: color.accentText,
      outlineOffset: "2px",
    },
  },
  svg: {
    display: "block",
    width: "100%",
    height: "auto",
    userSelect: "none",
    touchAction: "pan-y",
  },
  gridLine: {
    stroke: color.line,
    strokeWidth: 1,
  },
  guideLine: {
    stroke: color.lineStrong,
    strokeWidth: 1,
    strokeDasharray: "3 3",
  },
  barAccent: { fill: color.accent },
  barSuccess: { fill: color.success },
  barMuted: { fill: color.text },
  barPartial: { opacity: 0.45 },
  barDimmed: { opacity: 0.4 },
  avgLine: {
    fill: "none",
    stroke: color.text,
    strokeWidth: 1.75,
    strokeLinejoin: "round",
    strokeLinecap: "round",
    opacity: 0.78,
  },
  avgDot: {
    fill: color.text,
    stroke: color.surface,
    strokeWidth: 2,
  },
  axisLabel: {
    fill: color.muted,
    fontFamily: font.mono,
    fontSize: "11px",
  },
  tooltip: {
    fill: color.raise,
    stroke: color.lineStrong,
    strokeWidth: 1,
  },
  tooltipDay: {
    fill: color.muted,
    fontFamily: font.sans,
    fontSize: "11px",
    fontWeight: 600,
  },
  tooltipValue: {
    fill: color.text,
    fontFamily: font.mono,
    fontSize: "13px",
    fontWeight: 500,
  },
  tooltipSub: {
    fill: color.muted,
    fontFamily: font.mono,
    fontSize: "11px",
  },
  footer: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    fontSize: text.sm,
    color: color.muted,
  },
  legend: {
    display: "flex",
    flexWrap: "wrap",
    gap: space.md,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  legendItem: {
    display: "inline-flex",
    alignItems: "center",
    gap: space.xs,
  },
  swatchBar: {
    width: "10px",
    height: "10px",
    borderRadius: "2px",
  },
  swatchAccent: { backgroundColor: color.accent },
  swatchSuccess: { backgroundColor: color.success },
  swatchText: { backgroundColor: color.text },
  swatchPartial: { opacity: 0.45 },
  swatchLine: {
    width: "14px",
    height: "2px",
    borderRadius: radius.pill,
    backgroundColor: color.text,
    opacity: 0.78,
  },
  readout: {
    margin: 0,
    fontFamily: font.mono,
    fontSize: text.xs,
    color: color.text,
  },
});

const DEFAULT_WIDTH = 960;
const PAD_RIGHT = 12;
const PAD_TOP = 16;
const PAD_BOTTOM = 28;

export function AnalyticsChart({
  points,
  unitLabel,
  tone = "accent",
}: {
  points: readonly ChartPoint[];
  unitLabel: string;
  tone?: "accent" | "success" | "text";
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [chartWidth, setChartWidth] = useState(DEFAULT_WIDTH);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const node = stageRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const measured = Math.round(node.getBoundingClientRect().width);
      if (measured > 0) setChartWidth(Math.max(280, measured));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const compact = chartWidth < 500;
  const width = chartWidth;
  const height = compact ? 200 : 240;
  const padLeft = compact ? 36 : 48;
  const plotWidth = Math.max(120, width - padLeft - PAD_RIGHT);
  const plotHeight = height - PAD_TOP - PAD_BOTTOM;

  const count = points.length;
  const step = plotWidth / Math.max(1, count);
  const barWidth = Math.max(2, Math.min(22, step * 0.68));
  const rawPeak = Math.max(0, ...points.map((point) => point.value));
  const yMax = niceCeiling(rawPeak);
  const showRolling = count >= 14;
  const rolling = showRolling ? rollingAverage(points, 7) : [];
  const labeled = xLabelIndices(count, compact);
  const total = points.reduce((sum, point) => sum + point.value, 0);

  const barToneStyle =
    tone === "success" ? styles.barSuccess : tone === "text" ? styles.barMuted : styles.barAccent;
  const swatchToneStyle =
    tone === "success"
      ? styles.swatchSuccess
      : tone === "text"
        ? styles.swatchText
        : styles.swatchAccent;

  const updatePointer = (event: PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || count === 0) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * width;
    const rawIndex = Math.floor((svgX - padLeft) / step);
    const clamped = Math.max(0, Math.min(count - 1, rawIndex));
    setActiveIndex(clamped);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (count === 0) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      setActiveIndex((prev) => (prev === null ? 0 : Math.min(count - 1, prev + 1)));
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((prev) => (prev === null ? count - 1 : Math.max(0, prev - 1)));
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  };

  const avgPath = showRolling
    ? rolling
        .map((value, index) => {
          const cx = padLeft + index * step + step / 2;
          const cy = PAD_TOP + plotHeight - (value / yMax) * plotHeight;
          return `${index === 0 ? "M" : "L"}${cx.toFixed(1)} ${cy.toFixed(1)}`;
        })
        .join(" ")
    : "";

  const activePoint = activeIndex !== null ? points[activeIndex] : null;
  const activeCx = activeIndex !== null ? padLeft + activeIndex * step + step / 2 : 0;
  const activeAvg = activeIndex !== null && showRolling ? rolling[activeIndex] : null;
  const isActiveToday = activeIndex !== null && activeIndex === count - 1;

  // Keep tooltip inside SVG horizontal bounds
  const tooltipW = Math.min(190, plotWidth);
  const tooltipH = activeAvg !== null || activePoint?.detail ? 58 : 44;
  const tooltipX =
    activeCx + 12 + tooltipW <= width - PAD_RIGHT
      ? activeCx + 12
      : Math.max(padLeft, activeCx - 12 - tooltipW);
  const tooltipY = PAD_TOP + 4;

  const yTicks = [0, 0.5, 1];

  return (
    <div {...stylex.props(styles.wrap)}>
      <div
        ref={stageRef}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an interactive SVG chart cannot be an <input>.
        role="slider"
        tabIndex={0}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, count - 1)}
        aria-valuenow={activeIndex ?? count - 1}
        aria-valuetext={
          activePoint
            ? `${formatDay(activePoint.day)}: ${numberFormat.format(activePoint.value)} ${unitLabel.toLowerCase()}`
            : `${numberFormat.format(total)} ${unitLabel.toLowerCase()} over ${count} days`
        }
        onKeyDown={handleKeyDown}
        onBlur={() => setActiveIndex(null)}
        aria-label={`${unitLabel} per day: ${numberFormat.format(total)} over ${count} days, peaking at ${numberFormat.format(rawPeak)}. Use left and right arrow keys to inspect individual days.`}
        {...stylex.props(styles.stage)}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          onPointerMove={updatePointer}
          onPointerDown={updatePointer}
          onPointerLeave={() => setActiveIndex(null)}
          {...stylex.props(styles.svg)}
        >
          {yTicks.map((fraction) => {
            const y = PAD_TOP + plotHeight * (1 - fraction);
            const tickVal = Math.round(yMax * fraction);
            return (
              <g key={fraction}>
                <line
                  x1={padLeft}
                  x2={width - PAD_RIGHT}
                  y1={y}
                  y2={y}
                  {...stylex.props(styles.gridLine)}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  {...stylex.props(styles.axisLabel)}
                >
                  {numberFormat.format(tickVal)}
                </text>
              </g>
            );
          })}

          {activeIndex !== null && (
            <line
              x1={activeCx}
              x2={activeCx}
              y1={PAD_TOP}
              y2={PAD_TOP + plotHeight}
              {...stylex.props(styles.guideLine)}
            />
          )}

          {points.map((point, index) => {
            const x = padLeft + index * step + (step - barWidth) / 2;
            const rawHeight = (point.value / yMax) * plotHeight;
            // Clamp height cleanly above the baseline so small non-zero values never overflow downward.
            const barHeight = point.value > 0 ? Math.max(2, rawHeight) : 0;
            const y = PAD_TOP + plotHeight - barHeight;
            const isToday = index === count - 1;
            const isDimmed = activeIndex !== null && activeIndex !== index;

            return (
              <g key={point.day}>
                {barHeight > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx={Math.min(3, barWidth / 2)}
                    {...stylex.props(
                      barToneStyle,
                      isToday && activeIndex !== index && styles.barPartial,
                      isDimmed && styles.barDimmed
                    )}
                  />
                )}
                {labeled.has(index) && (
                  <text
                    x={
                      index === 0 && (count > 7 || compact)
                        ? padLeft
                        : index === count - 1 && (count > 7 || compact)
                          ? width - PAD_RIGHT
                          : padLeft + index * step + step / 2
                    }
                    y={height - 8}
                    textAnchor={
                      index === 0 && (count > 7 || compact)
                        ? "start"
                        : index === count - 1 && (count > 7 || compact)
                          ? "end"
                          : "middle"
                    }
                    {...stylex.props(styles.axisLabel)}
                  >
                    {formatDay(point.day)}
                  </text>
                )}
              </g>
            );
          })}

          {showRolling && rawPeak > 0 && <path d={avgPath} {...stylex.props(styles.avgLine)} />}

          {activeIndex !== null && activeAvg !== null && rawPeak > 0 && (
            <circle
              cx={activeCx}
              cy={PAD_TOP + plotHeight - (activeAvg / yMax) * plotHeight}
              r={3.5}
              {...stylex.props(styles.avgDot)}
            />
          )}

          {activePoint && (
            <g transform={`translate(${tooltipX}, ${tooltipY})`} pointerEvents="none">
              <rect width={tooltipW} height={tooltipH} rx={8} {...stylex.props(styles.tooltip)} />
              <text x={10} y={17} {...stylex.props(styles.tooltipDay)}>
                {formatDay(activePoint.day)}
                {isActiveToday ? " · today (UTC)" : ""}
              </text>
              <text x={10} y={34} {...stylex.props(styles.tooltipValue)}>
                {numberFormat.format(activePoint.value)} {unitLabel.toLowerCase()}
              </text>
              {(activePoint.detail || activeAvg !== null) && (
                <text x={10} y={49} {...stylex.props(styles.tooltipSub)}>
                  {activePoint.detail
                    ? activePoint.detail
                    : activeAvg !== null
                      ? `7d avg ${activeAvg.toFixed(1)}/day`
                      : ""}
                </text>
              )}
            </g>
          )}
        </svg>
      </div>

      <div {...stylex.props(styles.footer)}>
        <ul {...stylex.props(styles.legend)}>
          <li {...stylex.props(styles.legendItem)}>
            <span {...stylex.props(styles.swatchBar, swatchToneStyle)} /> {unitLabel}
          </li>
          <li {...stylex.props(styles.legendItem)}>
            <span {...stylex.props(styles.swatchBar, swatchToneStyle, styles.swatchPartial)} />{" "}
            Today (UTC, in progress)
          </li>
          {showRolling && (
            <li {...stylex.props(styles.legendItem)}>
              <span {...stylex.props(styles.swatchLine)} /> 7-day average
            </li>
          )}
        </ul>
        {activePoint && (
          <p aria-live="polite" {...stylex.props(styles.readout)}>
            {formatDay(activePoint.day)}
            {isActiveToday ? " (today)" : ""}: {numberFormat.format(activePoint.value)}
            {activePoint.detail ? ` (${activePoint.detail})` : ""}
            {activeAvg !== null ? ` · 7d avg ${activeAvg.toFixed(1)}` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
