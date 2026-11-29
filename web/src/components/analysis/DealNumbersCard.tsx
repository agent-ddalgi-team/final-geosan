// 영업 분석 › "영업기회 · 예상 매출" 카드(#1025, PM 결정 2026-11-30). 숫자 카드 4칸 바로 아래 · 그림 위.
// 새 영업기회 건수와, 담당자가 기업 상세 "예상 거래"에 직접 적은 금액의 합계 · 단계별 성사율 · 기대 매출 · 기대 이익을 보인다.
// 숫자는 모두 서버가 준 값이다(GET /deal-numbers). 화면은 더하거나 곱하지 않고 글로 옮기기만 한다. AI를 쓰지 않는다.
// 기간 고르기는 "새 영업기회" 한 칸에만 쓰인다(예상 매출 · 기대값은 기간과 상관없이 지금 기준). 기간이 바뀌면 다시 읽는다.
// 곁들이는 카드다: 읽는 중이면 조용한 한 줄, 못 읽으면 이 카드 안에만 한 줄 + [다시 읽기]. 다른 표 · 그림은 그대로다.
// 거산 내부 숫자라 엑셀 · AI로 내보내는 단추를 두지 않는다.
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getDealNumbers } from '../../api/dealEstimates';
import type { DealNumbers, DealStepRow } from '../../api/dealEstimates';
import type { AnalysisPeriod } from '../../api/salesAnalysis';
import { dealNumbersTexts as t, labelFor, salesStepLabels } from '../../labels/ko';
import {
  accent,
  chartTheme,
  colors,
  dealNumbersTheme as theme,
  radius,
  tagPalette,
  typography,
} from '../../theme/tokens';
import { formatManwon, formatRatio } from '../../utils/manwon';
import { chartSecondary } from '../common/ChartFrame';
import DealTile, { dealEstimatePath, dealTileRow } from './DealTile';
import { analysisCell, analysisHead } from './ProcessAnalysisTable';

/** 금액을 안 적은 회사 이름을 한 번에 보이는 수. 넘으면 "외 n곳". 화면 모양값이다. */
export const MISSING_SHOWN = 8;

const small = { fontSize: 12.5, color: colors.textDimmed } as const;
const subTitle = { margin: 0, fontSize: typography.fontSize, fontWeight: 600 } as const;
// 여덟 열이 좁은 본문(코치 칸이 열린 노트북)에도 들어가게 좌우 여백을 분석 표 기본(12)보다 줄인다.
const CELL_PADDING = '8px 8px';
const numberCell: CSSProperties = {
  ...analysisCell,
  padding: CELL_PADDING,
  textAlign: 'right',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
};
const stepHead: CSSProperties = { ...analysisHead, padding: CELL_PADDING };
const numberHead: CSSProperties = { ...stepHead, textAlign: 'right' };
const rowHead: CSSProperties = {
  ...analysisCell,
  padding: CELL_PADDING,
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
  fontWeight: 700,
};
const smallButton: CSSProperties = {
  cursor: 'pointer',
  font: 'inherit',
  fontSize: typography.fontSizeSecondary,
  padding: '3px 12px',
  borderRadius: radius.controlSm,
  border: `1px solid ${colors.border}`,
  background: colors.bgContainer,
  color: colors.text,
};

/** 모양이 다른 응답(옛 서버 등)은 성공으로 치지 않는다. */
function isDealNumbers(value: unknown): value is DealNumbers {
  const data = value as Partial<DealNumbers> | null | undefined;
  return Boolean(
    data &&
    data.basis &&
    data.pipeline &&
    Array.isArray(data.pipeline.bySalesStep) &&
    Array.isArray(data.pipeline.missing) &&
    data.newOpportunities &&
    Array.isArray(data.newOpportunities.monthly) &&
    data.onHold &&
    data.won,
  );
}

function stepName(step: string): string {
  return labelFor(salesStepLabels, step);
}

/** 성사율을 못 내(판단 보류) 기대값에서 빠진 단계 줄: 금액을 적은 회사가 있는 줄만. */
export function heldRows(rows: DealStepRow[]): DealStepRow[] {
  return rows.filter((row) => row.winRate.ratio === null && row.filledCount > 0);
}

/** 아직 보일 것이 없는가: 진행 중인 회사도, 최근 달의 새 영업기회도, 따로 적힌 금액(보류 · 성사)도 없다. */
export function isEmptyDealNumbers(data: DealNumbers): boolean {
  return (
    data.pipeline.companyCount === 0 &&
    data.newOpportunities.monthly.every((month) => month.count === 0) &&
    data.onHold.filledCount === 0 &&
    data.won.filledCount === 0
  );
}

function Tiles({ data }: { data: DealNumbers }) {
  const { newOpportunities: fresh, pipeline } = data;
  // 서버가 기간 건수를 줬으면 기간을 고른 것이다. 안 줬으면 이번 달 · 지난달.
  const inPeriod = fresh.inPeriod;
  return (
    <ul aria-label={t.tilesLabel} data-testid="deal-tiles" style={dealTileRow}>
      <DealTile
        basis={theme.tileWideBasis}
        id="new"
        accent
        label={t.tileNew}
        value={t.count(inPeriod ?? fresh.thisMonth)}
        sub={
          inPeriod !== null
            ? t.tileNewInPeriod(fresh.previousPeriod)
            : t.tileNewThisMonth(fresh.lastMonth)
        }
      />
      <DealTile
        basis={theme.tileWideBasis}
        id="revenue"
        label={t.tileRevenue}
        value={formatManwon(pipeline.revenueManwon)}
        sub={t.tileRevenueSub(
          pipeline.filledCount,
          Math.max(0, pipeline.companyCount - pipeline.filledCount),
        )}
      />
      <DealTile
        basis={theme.tileWideBasis}
        id="profit"
        label={t.tileProfit}
        value={formatManwon(pipeline.profitManwon)}
        sub={t.tileProfitSub(pipeline.profitFilledCount)}
      />
      <DealTile
        basis={theme.tileWideBasis}
        id="expected-revenue"
        label={t.tileExpectedRevenue}
        value={formatManwon(pipeline.expectedRevenueManwon)}
        sub={t.tileExpectedSub}
      />
      <DealTile
        basis={theme.tileWideBasis}
        id="expected-profit"
        label={t.tileExpectedProfit}
        value={formatManwon(pipeline.expectedProfitManwon)}
        sub={t.tileExpectedSub}
      />
    </ul>
  );
}

function Expected({ value }: { value: number | null }) {
  if (value === null) return <span style={{ color: colors.textDimmed }}>{t.dash}</span>;
  return <b>{formatManwon(value)}</b>;
}

function StepTable({ data }: { data: DealNumbers }) {
  const { pipeline } = data;
  const heads = [
    t.columnCompanies,
    t.columnFilled,
    t.columnRevenue,
    t.columnProfit,
    t.columnRatio,
    t.columnExpectedRevenue,
    t.columnExpectedProfit,
  ];
  return (
    // 좁은 본문에서는 표 안에서 옆으로 넘겨 본다(키보드로도 넘길 수 있게 초점을 받는다).
    <div
      tabIndex={0}
      role="region"
      aria-label={t.stepTableLabel}
      data-testid="deal-step-scroll"
      style={{ overflowX: 'auto' }}
    >
      <table data-testid="deal-step-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th scope="col" style={stepHead}>
              {t.columnStep}
            </th>
            {heads.map((name) => (
              <th key={name} scope="col" style={numberHead}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pipeline.bySalesStep.map((row) => (
            <tr key={row.step} data-testid="deal-step-row" data-step={row.step}>
              <th scope="row" style={rowHead}>
                {stepName(row.step)}
              </th>
              <td style={numberCell}>{t.places(row.companyCount)}</td>
              <td style={numberCell}>{t.places(row.filledCount)}</td>
              <td style={numberCell}>{formatManwon(row.revenueManwon)}</td>
              <td style={numberCell}>{formatManwon(row.profitManwon)}</td>
              <td style={numberCell} data-testid="deal-step-ratio">
                {row.winRate.ratio === null ? (
                  <span
                    data-testid="deal-step-held"
                    style={{
                      display: 'inline-block',
                      padding: '2px 7px',
                      borderRadius: radius.tag,
                      background: tagPalette.warn.bg,
                      color: tagPalette.warn.fg,
                      fontSize: 12.5,
                    }}
                  >
                    {t.ratioHeld(row.winRate.closed)}
                  </span>
                ) : (
                  <>
                    {formatRatio(row.winRate.ratio)}{' '}
                    <span style={small}>{t.ratioBasis(row.winRate.closed, row.winRate.won)}</span>
                  </>
                )}
              </td>
              <td style={numberCell} data-testid="deal-step-expected-revenue">
                <Expected value={row.expectedRevenueManwon} />
              </td>
              <td style={numberCell} data-testid="deal-step-expected-profit">
                <Expected value={row.expectedProfitManwon} />
              </td>
            </tr>
          ))}
          <tr data-testid="deal-step-total" style={{ background: theme.softBg }}>
            <th scope="row" style={rowHead}>
              {t.totalRow}
            </th>
            <td style={{ ...numberCell, fontWeight: 700 }}>{t.places(pipeline.companyCount)}</td>
            <td style={{ ...numberCell, fontWeight: 700 }}>{t.places(pipeline.filledCount)}</td>
            <td style={{ ...numberCell, fontWeight: 700 }}>
              {formatManwon(pipeline.revenueManwon)}
            </td>
            <td style={{ ...numberCell, fontWeight: 700 }}>
              {formatManwon(pipeline.profitManwon)}
            </td>
            <td style={numberCell} />
            <td style={numberCell}>
              <b>{formatManwon(pipeline.expectedRevenueManwon)}</b>
            </td>
            <td style={numberCell}>
              <b>{formatManwon(pipeline.expectedProfitManwon)}</b>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** 표 아래 안내 줄들: 판단 보류로 빠진 금액 · 금액을 안 적은 회사 · 보류 회사의 금액. 해당할 때만 그린다. */
function Notes({ data }: { data: DealNumbers }) {
  const { pipeline, onHold, basis } = data;
  const held = heldRows(pipeline.bySalesStep);
  const shown = pipeline.missing.slice(0, MISSING_SHOWN);
  const hidden = pipeline.missing.length - shown.length;
  return (
    <>
      {pipeline.heldOutCount > 0 && held.length > 0 ? (
        <p
          data-testid="deal-held-notice"
          style={{
            margin: 0,
            padding: '8px 12px',
            borderRadius: radius.controlSm,
            background: theme.notice.bg,
            border: `1px solid ${theme.notice.border}`,
            color: theme.notice.fg,
            fontSize: typography.fontSizeSecondary,
            lineHeight: 1.6,
          }}
        >
          {t.heldNotice(
            held.map((row) => t.heldPart(stepName(row.step), row.filledCount)).join(' · '),
            formatManwon(pipeline.heldOutRevenueManwon),
            basis.minSampleForRatio,
          )}
        </p>
      ) : null}
      {pipeline.missing.length > 0 ? (
        <p
          data-testid="deal-missing"
          style={{ margin: 0, ...chartSecondary, lineHeight: 1.7, overflowWrap: 'anywhere' }}
        >
          {t.missingLead(pipeline.missing.length)}{' '}
          {shown.map((company, index) => (
            <span key={company.oppId}>
              {index > 0 ? ' · ' : null}
              <Link
                to={dealEstimatePath(company.oppId)}
                aria-label={t.missingLinkLabel(company.name)}
                data-testid="deal-missing-link"
                style={{ color: accent.text, fontWeight: 600 }}
              >
                {company.name}
              </Link>
            </span>
          ))}
          {hidden > 0 ? (
            <span data-testid="deal-missing-more"> {t.missingMore(hidden)}</span>
          ) : null}
        </p>
      ) : null}
      {onHold.filledCount > 0 ? (
        <p data-testid="deal-on-hold" style={{ margin: 0, ...small }}>
          {t.onHoldNote(onHold.filledCount, formatManwon(onHold.revenueManwon))}
        </p>
      ) : null}
    </>
  );
}

/** 달마다 새 영업기회 막대. 맨 끝(이번 달)만 진한 색이고, 건수는 막대 위 글자와 읽어 주는 말이 전한다. */
function MonthlyBars({ monthly }: { monthly: DealNumbers['newOpportunities']['monthly'] }) {
  const max = Math.max(0, ...monthly.map((month) => month.count));
  const reading = t.monthlyAria(
    monthly.map((month) => t.monthlyPart(t.monthLabel(month.month), month.count)).join(', '),
  );
  return (
    <div
      role="img"
      aria-label={reading}
      data-testid="deal-monthly"
      style={{
        display: 'flex',
        gap: 6,
        alignItems: 'flex-end',
        height: theme.chartHeight,
        borderBottom: `1px solid ${chartTheme.line}`,
      }}
    >
      {monthly.map((month, index) => {
        const isNow = index === monthly.length - 1;
        const height =
          month.count > 0 && max > 0
            ? Math.max(theme.barStub, Math.round((month.count / max) * theme.barMaxHeight))
            : theme.barStub;
        return (
          <div
            key={month.month}
            data-testid="deal-monthly-bar"
            data-month={month.month}
            data-count={month.count}
            data-now={isNow ? 'true' : undefined}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 4,
            }}
          >
            <span
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                color: colors.text,
              }}
            >
              {month.count}
            </span>
            <span
              data-testid="deal-monthly-bar-fill"
              style={{
                width: theme.barWidth,
                maxWidth: '100%',
                height,
                borderRadius: '4px 4px 0 0',
                background: isNow ? theme.barNow : theme.barPast,
              }}
            />
            <span style={{ fontSize: 12, color: colors.textDimmed, whiteSpace: 'nowrap' }}>
              {t.monthLabel(month.month)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function WonBox({ won }: { won: DealNumbers['won'] }) {
  return (
    <div
      data-testid="deal-won"
      style={{
        padding: '10px 12px',
        borderRadius: theme.tileRadius,
        background: theme.softBg,
        fontSize: typography.fontSizeSecondary,
        lineHeight: 1.65,
      }}
    >
      <b>{t.wonLead}</b> {t.places(won.companyCount)}
      {won.filledCount > 0 ? (
        <span data-testid="deal-won-amounts">
          {' · '}
          {t.wonRevenue}{' '}
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>{formatManwon(won.revenueManwon)}</b>
          {/* 예상 이익은 원가를 적은 회사만 더한 값이다. 0이면(원가를 적은 곳이 없으면) 줄이지 않고 뺀다. */}
          {won.profitManwon !== 0 ? (
            <>
              {' · '}
              {t.wonProfit}{' '}
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{formatManwon(won.profitManwon)}</b>
            </>
          ) : null}
          <span data-testid="deal-won-note" style={{ display: 'block', ...small }}>
            {t.wonNote}
          </span>
        </span>
      ) : null}
    </div>
  );
}

function Method({ basis }: { basis: DealNumbers['basis'] }) {
  const lines: Array<[string, string]> = [
    [t.methodNewTerm, t.methodNew(stepName(basis.opportunityStep))],
    [t.methodAmountTerm, t.methodAmount],
    [t.methodProfitTerm, t.methodProfit],
    [
      t.methodRatioTerm,
      t.methodRatio(t.methodWindow(basis.closedWindowDays), basis.minSampleForRatio),
    ],
    [t.methodExpectedTerm, t.methodExpected],
  ];
  return (
    <details data-testid="deal-method">
      <summary
        data-testid="deal-method-toggle"
        style={{ cursor: 'pointer', fontSize: typography.fontSizeSecondary, fontWeight: 600 }}
      >
        {t.methodTitle}
      </summary>
      <ul
        style={{
          margin: '8px 0 0',
          paddingLeft: 18,
          display: 'grid',
          gap: 4,
          ...chartSecondary,
          lineHeight: 1.6,
        }}
      >
        {lines.map(([term, text]) => (
          <li key={term} data-testid="deal-method-line">
            <b style={{ color: colors.text }}>{term}</b> = {text}
          </li>
        ))}
      </ul>
    </details>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <section
      aria-labelledby="deal-numbers-title"
      data-testid="deal-numbers"
      style={{
        display: 'grid',
        gap: 14,
        minWidth: 0,
        background: chartTheme.cardBg,
        border: `1px solid ${chartTheme.cardBorder}`,
        borderRadius: radius.card,
        padding: 24,
        color: chartTheme.text,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 10px' }}>
        <h2
          id="deal-numbers-title"
          style={{ margin: 0, fontSize: typography.fontSizeCardTitle, fontWeight: 600 }}
        >
          {t.title}
        </h2>
        <span data-testid="deal-numbers-hint" style={chartSecondary}>
          {t.hint}
        </span>
      </div>
      {children}
    </section>
  );
}

export interface DealNumbersCardProps {
  /** 영업 분석 화면에서 고른 기간. 새 영업기회 건수에만 쓰인다. */
  period: AnalysisPeriod;
  /** 화면이 [다시 시도]로 분석표를 다시 읽을 때 올라가는 수. 바뀌면 이 카드도 다시 읽는다. */
  reloadKey?: number;
}

export default function DealNumbersCard({ period, reloadKey = 0 }: DealNumbersCardProps) {
  const [retry, setRetry] = useState(0);
  const key = `${reloadKey}:${retry}:${period.from ?? ''}~${period.to ?? ''}`;
  const [state, setState] = useState<{ key: string; data?: DealNumbers; failed?: boolean } | null>(
    null,
  );

  useEffect(() => {
    const controller = new AbortController();
    getDealNumbers(controller.signal, period)
      .then((envelope) => {
        if (controller.signal.aborted) return;
        if (isDealNumbers(envelope.data)) setState({ key, data: envelope.data });
        else setState({ key, failed: true });
      })
      .catch(() => {
        // 못 읽으면 숫자를 지어내지 않고 이 카드 안에만 알린다.
        if (!controller.signal.aborted) setState({ key, failed: true });
      });
    return () => controller.abort();
    // key가 period · reloadKey · retry를 대신한다(같은 기간이면 다시 부르지 않는다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = state?.key === key ? state : null;
  if (!current) {
    return (
      <Shell>
        <p
          data-testid="deal-numbers-loading"
          role="status"
          style={{ margin: 0, ...chartSecondary }}
        >
          {t.loading}
        </p>
      </Shell>
    );
  }
  const data = current.data;
  if (current.failed || !data) {
    return (
      <Shell>
        <div
          role="alert"
          data-testid="deal-numbers-error"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}
        >
          <span>{t.loadError}</span>
          <button
            type="button"
            data-testid="deal-numbers-retry"
            onClick={() => setRetry((n) => n + 1)}
            style={smallButton}
          >
            {t.retry}
          </button>
        </div>
      </Shell>
    );
  }
  if (isEmptyDealNumbers(data)) {
    return (
      <Shell>
        <p data-testid="deal-numbers-empty" style={{ margin: 0, ...chartSecondary }}>
          {t.empty}
        </p>
        <Method basis={data.basis} />
      </Shell>
    );
  }

  const { pipeline } = data;
  const monthly = data.newOpportunities.monthly;
  return (
    <Shell>
      <div style={{ display: 'grid', gap: 8 }}>
        <Tiles data={data} />
        <p data-testid="deal-now-note" style={{ margin: 0, ...small }}>
          {t.nowNote}
        </p>
      </div>
      {/* 왼쪽 표 | 오른쪽 달마다 새 영업기회 · 성사한 곳. 표가 여덟 열을 다 보일 폭(620)을 먼저 갖고,
          그 옆에 오른쪽 칸이 들어갈 자리가 없으면 오른쪽 칸이 표 아래로 내려간다. */}
      <div
        data-testid="deal-body"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '18px 22px', alignItems: 'start' }}
      >
        <div style={{ flex: '3 1 620px', minWidth: 0, display: 'grid', gap: 10 }}>
          <h3 style={subTitle}>
            {t.stepTitle}{' '}
            <span data-testid="deal-step-hint" style={{ ...small, fontWeight: 400 }}>
              {t.stepHint(pipeline.companyCount)}
            </span>
          </h3>
          <StepTable data={data} />
          <Notes data={data} />
        </div>
        <div
          data-testid="deal-side"
          style={{
            flex: '1 1 240px',
            minWidth: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            alignItems: 'start',
          }}
        >
          {monthly.length > 0 ? (
            <div style={{ flex: '1 1 220px', minWidth: 0, display: 'grid', gap: 8 }}>
              <h3 style={subTitle}>
                {t.monthlyTitle}{' '}
                <span style={{ ...small, fontWeight: 400 }}>{t.monthlyHint(monthly.length)}</span>
              </h3>
              <MonthlyBars monthly={monthly} />
            </div>
          ) : null}
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <WonBox won={data.won} />
          </div>
        </div>
      </div>
      <Method basis={data.basis} />
    </Shell>
  );
}
