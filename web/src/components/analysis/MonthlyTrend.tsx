// 영업 분석 "월별 추세"(#802, PM 지시 2026-11-22). 서버가 센 최근 12개월 접촉·성사·거절 회사 수를 보인다.
// 기간 선택과 상관없고 AI를 쓰지 않는다. 옛 서버(칸 없음)면 그리지 않는다.
// #972(새 시안): 달마다 막대 셋 → 접촉한 회사 수의 선 + 옅은 면. 성사·거절 값은 그리지 않고, 달에 손을 올리면 뜨는 글과
// 화면 읽기용 글("11월: 접촉 5 · 성사 1 · 거절 2"), 그림 아래 요약 문장으로 그대로 전한다.
// #983에서 영업 홈 카드가 낮춰 쓰려고 그림 높이를 고르는 height를 더했다. #1027(PM 결정 2026-11-30)로 영업 홈 카드는
// 없앴고 지금은 영업 분석만 쓴다(기본 높이). height는 고를 수 있는 값으로 남겨 둔다.
import { useState } from 'react';
import type { MonthTrendRow } from '../../api/salesAnalysis';
import { monthlyTrendTexts as t } from '../../labels/ko';
import { accent, colors, ok, warn } from '../../theme/tokens';
import ChartFrame, { chartSecondary as secondary } from '../common/ChartFrame';
import { monthlyReading } from './chartSummaries';

/** 선 그림의 그리는 칸(SVG 좌표). 가로는 화면 폭에 맞춰 늘어나고 세로는 170px 고정이다. */
const VIEW = { width: 600, height: 170, base: 162, top: 24 } as const;

export interface TrendPoint {
  month: string;
  /** 접촉한 회사 수(선이 그리는 값). */
  value: number;
  x: number;
  y: number;
}

/**
 * 달마다 선이 지나는 점. 가로는 그 달 칸의 가운데(아래 달 이름·손 올림 칸과 맞춘다),
 * 세로는 접촉한 회사 수(가장 많은 달이 맨 위, 0곳이면 바닥). 값을 새로 만들지 않는다.
 */
const outcomeLines = [
  { key: 'won', color: ok.text, borderStyle: 'dashed', dash: '10 6', width: 3.5 },
  { key: 'lost', color: warn.text, borderStyle: 'dotted', dash: '1 7', width: 2 },
] as const;

type TrendMetric = 'contacted' | 'won' | 'lost';

function yFor(value: number, max: number): number {
  return max > 0 ? VIEW.base - (value / max) * (VIEW.base - VIEW.top) : VIEW.base;
}

export function trendPoints(
  rows: MonthTrendRow[],
  metric: TrendMetric = 'contacted',
  max = Math.max(0, ...rows.map((row) => row[metric])),
): TrendPoint[] {
  const column = VIEW.width / Math.max(rows.length, 1);
  return rows.map((row, index) => ({
    month: row.month,
    value: row[metric],
    x: round(column * (index + 0.5)),
    y: round(yFor(row[metric], max)),
  }));
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** 선(M x y L x y …). */
export function trendLinePath(points: TrendPoint[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x} ${point.y}`).join(' ');
}

/** 선 아래 옅은 면: 선을 따라간 뒤 바닥으로 내려 닫는다. */
function trendAreaPath(points: TrendPoint[]): string {
  if (points.length === 0) return '';
  const first = points[0];
  const last = points[points.length - 1];
  return `${trendLinePath(points)} L${last.x} ${VIEW.height} L${first.x} ${VIEW.height} Z`;
}

/** 낮춘 그림 높이: 기본(170)의 절반쯤. 화면 모양값이다(#983 영업 홈 카드가 썼고, #1027 뒤로는 쓰는 화면이 없다). */
export const TREND_HEIGHT_SHORT = 88;

/**
 * 선 + 옅은 면 + 달 이름 축. 틀(제목·요약) 없이 그림만 쓸 때.
 * height: 그림 높이(px). 안 주면 170. 선의 좌표는 그대로 두고 세로로만 줄인다(값은 달 칸 글이 전한다).
 */
export function MonthlyTrendChart({
  rows,
  height = VIEW.height,
  showOutcomes = false,
}: {
  rows: MonthTrendRow[];
  height?: number;
  showOutcomes?: boolean;
}) {
  const [hidden, setHidden] = useState<Partial<Record<TrendMetric, boolean>>>({});
  const peak = Math.max(0, ...rows.map((row) => Math.max(row.contacted, row.won, row.lost)));
  const scale = Math.max(1, peak > 1 ? Math.ceil(peak / 2) * 2 : peak);
  const points = trendPoints(rows, 'contacted', showOutcomes ? scale : undefined);
  const ticks = scale > 1 ? [0, scale / 2, scale] : [0, 1];
  const keys = [
    { key: 'contacted', color: accent.bright, borderStyle: 'solid' } as const,
    ...outcomeLines,
  ];
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {showOutcomes ? (
        <ul
          aria-label="그래프 범례"
          data-testid="monthly-trend-series"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px 16px',
            ...secondary,
          }}
        >
          {keys.map(({ key, color, borderStyle }) => (
            <li key={key}>
              <button
                type="button"
                aria-pressed={!hidden[key]}
                onClick={() => setHidden((previous) => ({ ...previous, [key]: !previous[key] }))}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: '1px solid ' + colors.borderSecondary,
                  borderRadius: 12,
                  padding: '2px 8px',
                  background: 'transparent',
                  color: 'inherit',
                  font: 'inherit',
                  cursor: 'pointer',
                  opacity: hidden[key] ? 0.55 : 1,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{ width: 22, borderTop: '3px ' + borderStyle + ' ' + color }}
                />
                {t.legend[key]}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: showOutcomes ? 'max-content minmax(0, 1fr)' : 'minmax(0, 1fr)',
          gap: 8,
        }}
      >
        {showOutcomes ? (
          <div
            aria-hidden="true"
            style={{ position: 'relative', width: '3ch', height, ...secondary }}
          >
            {ticks.map((tick) => (
              <span
                key={tick}
                style={{
                  position: 'absolute',
                  right: 0,
                  top: (yFor(tick, scale) / VIEW.height) * height,
                  transform: 'translateY(-50%)',
                }}
              >
                {tick}
              </span>
            ))}
          </div>
        ) : null}
        <div style={{ overflowX: 'auto' }}>
          <div style={{ position: 'relative', minWidth: rows.length * 28 }}>
            {/* 값은 아래 달 칸의 글(aria-label·title)이 전하므로 그림 자체는 화면 읽기에서 뺀다. */}
            <svg
              aria-hidden="true"
              data-testid="monthly-trend-line"
              viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
              preserveAspectRatio="none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height,
                display: 'block',
                pointerEvents: 'none',
              }}
            >
              {showOutcomes ? (
                ticks.map((tick) => {
                  const y = yFor(tick, scale);
                  return (
                    <line
                      key={tick}
                      x1={0}
                      x2={VIEW.width}
                      y1={y}
                      y2={y}
                      stroke={colors.borderSecondary}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })
              ) : (
                <path
                  data-testid="monthly-trend-area"
                  d={trendAreaPath(points)}
                  fill={accent.soft}
                />
              )}
              {!showOutcomes || !hidden.contacted ? (
                <path
                  data-testid="monthly-trend-path"
                  d={trendLinePath(points)}
                  fill="none"
                  stroke={accent.bright}
                  strokeWidth={showOutcomes ? 5 : 2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null}
              {showOutcomes
                ? outcomeLines
                    .filter(({ key }) => !hidden[key])
                    .map(({ key, color, dash, width }) => (
                      <path
                        key={key}
                        data-testid={'monthly-trend-' + key + '-path'}
                        d={trendLinePath(trendPoints(rows, key, scale))}
                        fill="none"
                        stroke={color}
                        strokeWidth={width}
                        strokeDasharray={dash}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))
                : null}
            </svg>
            <ol
              style={{
                position: 'relative',
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'grid',
                gridTemplateColumns: `repeat(${rows.length}, minmax(28px, 1fr))`,
              }}
            >
              {rows.map((row) => {
                const text = t.row(t.monthLabel(row.month), row.contacted, row.won, row.lost);
                return (
                  <li
                    key={row.month}
                    data-testid="monthly-trend-month"
                    data-contacted={row.contacted}
                    aria-label={text}
                    title={text}
                    style={{ display: 'grid', justifyItems: 'center', gap: 6 }}
                  >
                    {/* 선 위 빈 칸: 이 달 어디에 손을 올려도 값이 뜬다. */}
                    <span aria-hidden="true" style={{ display: 'block', height }} />
                    <span style={secondary}>{t.monthLabel(row.month)}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MonthlyTrend({
  rows,
  height,
}: {
  rows?: MonthTrendRow[];
  /** 그림 높이(px). 안 주면 기본 높이. */
  height?: number;
}) {
  if (!rows || rows.length === 0) return null;
  const max = Math.max(0, ...rows.map((row) => Math.max(row.contacted, row.won, row.lost)));
  const reading = max === 0 ? null : monthlyReading(rows);
  return (
    <ChartFrame
      id="monthly-trend"
      title={t.title}
      callout={reading?.callout ?? null}
      summary={reading?.summary ?? null}
      fill
      legend={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', ...secondary }}>
          <span>{t.note}</span>
          <span data-testid="monthly-trend-legend">
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: 14,
                height: 3,
                borderRadius: 2,
                background: accent.bright,
                marginRight: 6,
                verticalAlign: 'middle',
              }}
            />
            {t.lineLegend}
          </span>
        </div>
      }
    >
      {max === 0 ? (
        <p data-testid="monthly-trend-empty" style={{ ...secondary, margin: 0 }}>
          {t.empty}
        </p>
      ) : (
        <MonthlyTrendChart rows={rows} height={height} />
      )}
    </ChartFrame>
  );
}
