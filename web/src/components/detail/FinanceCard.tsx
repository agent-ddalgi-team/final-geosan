// 기업 상세 "재무정보" 칸(#1020 → #1024). #1024(PM 결정 2026-11-30 캔버스 "7-수정안 3"): 둘째 줄 왼쪽 반 폭,
// 오른쪽은 영업 단계. 네 칸을 한 줄로 나란히 두고, 좁아서 칸 아래 글은 짧게("2025년" · "자산의 59%"),
// 결산 · 자산 금액은 출처 줄로 옮겼다. (#1020에서는 연보라 요약 상자 바로 아래 한 줄을 다 쓰는 "재무" 칸이었다.)
// 전에는(#1018) 종업원 수 · 연매출 · 재무정보 칸 3개가 원 단위 금액으로 따로 있었고, 후보의 약 91%는 재무가 없어
// "미확인" 칸 두 개가 영업 단계 · 연락처를 아래로 밀었다. 이제는:
//   재무가 있으면 — 연매출 · 영업이익 · 순이익 · 부채 네 칸(억 · 만 단위)과 출처 한 줄, 제목 줄 오른쪽 [접기 ▴]
//   재무가 없으면 — "공시 재무 없음 — …" 한 줄 칸(접어도 줄어드는 게 없어 단추 없음)
// 처음엔 펼쳐 있고, 접은 상태는 그 브라우저가 기억해 다른 회사 상세도 접힌 채로 열린다.
// 값은 서버가 같은 회사로 확인해 저장해 둔 공시 숫자만 읽는다(상세를 열 때 바깥 API를 부르지 않는다, 계약 C1).
import { useState } from 'react';
import type { AnnualRevenue, FinancialAmount, FinancialMetrics } from '../../api/types';
import { detailFinance } from '../../labels/ko';
import { accent, colors, detailLayout, detailTheme, radius, typography } from '../../theme/tokens';

/** 접은 상태를 기억하는 브라우저 저장 이름. 값 "true"면 접힘. */
export const FINANCE_HIDDEN_STORAGE_KEY = 'geosan.detailFinanceHidden';

const EOK = 100_000_000;
const JO = 1_000_000_000_000;
const MAN = 10_000;

/** 소수 한 자리까지, ".0"은 떼어 낸다. 예: 28.57 → "28.6", 32.0 → "32". */
function oneDecimal(value: number): string {
  return (Math.round(value * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
}

/**
 * 원 단위 정수 문자열을 읽기 쉬운 단위로. 예: "2857247000" → "28.6억", "86853000" → "8,685만",
 * "-1234567" → "-123만", "1500000000000" → "1.5조". 숫자가 아니면 그대로 돌려준다.
 */
export function formatKrwShort(amountKrw: string): string {
  let value: number;
  try {
    value = Number(BigInt(amountKrw));
  } catch {
    return amountKrw;
  }
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= JO) return `${sign}${oneDecimal(abs / JO)}${detailFinance.unitJo}`;
  if (abs >= EOK) return `${sign}${oneDecimal(abs / EOK)}${detailFinance.unitEok}`;
  if (abs >= MAN)
    return `${sign}${Math.floor(abs / MAN).toLocaleString('ko-KR')}${detailFinance.unitMan}`;
  return `${sign}${abs.toLocaleString('ko-KR')}${detailFinance.unitWon}`;
}

/** 두 금액이 같은 해 것이고 아래쪽(분모)이 0보다 크면 몇 %인지(반올림), 아니면 null. */
function percentOf(part: FinancialAmount | null, whole: AnnualRevenue | null): number | null {
  if (!part || !whole || part.fiscalYear !== whole.fiscalYear) return null;
  const denominator = Number(BigInt(whole.amountKrw));
  if (!(denominator > 0)) return null;
  return Math.round((Number(BigInt(part.amountKrw)) / denominator) * 100);
}

function readHidden(): boolean {
  try {
    return window.localStorage.getItem(FINANCE_HIDDEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeHidden(hidden: boolean) {
  try {
    if (hidden) window.localStorage.setItem(FINANCE_HIDDEN_STORAGE_KEY, 'true');
    else window.localStorage.removeItem(FINANCE_HIDDEN_STORAGE_KEY);
  } catch {
    // 저장이 막힌 브라우저면 이번 화면에서만 접힌다.
  }
}

interface Stat {
  key: string;
  label: string;
  value: AnnualRevenue | FinancialAmount | null;
  sub: string | null;
}

export interface FinanceCardProps {
  annualRevenue: AnnualRevenue | null;
  financialMetrics: FinancialMetrics | null;
}

export default function FinanceCard({ annualRevenue, financialMetrics }: FinanceCardProps) {
  const [hidden, setHidden] = useState(readHidden);
  const metrics = financialMetrics;
  const operating = metrics?.operatingProfit ?? null;
  const net = metrics?.netIncome ?? null;
  const assets = metrics?.totalAssets ?? null;
  const liabilities = metrics?.totalLiabilities ?? null;
  const headingId = 'detail-finance-heading';

  const sectionStyle = {
    background: colors.bgContainer,
    border: `1px solid ${detailTheme.border}`,
    borderRadius: detailTheme.radius,
    padding: detailLayout.cardPadding,
    display: 'grid',
    gap: 10,
    alignContent: 'start',
    boxSizing: 'border-box',
  } as const;
  const bar = (
    <span
      aria-hidden="true"
      style={{
        width: 4,
        height: 17,
        borderRadius: 2,
        background: detailLayout.blockBar,
        flex: 'none',
        alignSelf: 'center',
      }}
    />
  );
  const heading = (
    <h2 id={headingId} style={{ margin: 0, fontSize: detailLayout.cardTitleSize, fontWeight: 700 }}>
      {detailFinance.title}
    </h2>
  );

  const all = [annualRevenue, operating, net, assets, liabilities];
  if (!all.some(Boolean)) {
    return (
      <section
        aria-labelledby={headingId}
        data-testid="detail-finance"
        data-state="none"
        style={sectionStyle}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 }}>
          {bar}
          {heading}
          <span data-testid="detail-finance-none" style={{ color: colors.textSecondary }}>
            {detailFinance.none}
          </span>
        </div>
      </section>
    );
  }

  const revenuePercent = percentOf(operating, annualRevenue);
  const assetsPercent = percentOf(liabilities, assets);
  const yearOf = (value: { fiscalYear: number } | null) =>
    value ? detailFinance.yearShort(value.fiscalYear) : null;
  const stats: Stat[] = [
    {
      key: 'revenue',
      label: detailFinance.revenue,
      value: annualRevenue,
      sub: yearOf(annualRevenue),
    },
    {
      key: 'operatingProfit',
      label: detailFinance.operatingProfit,
      value: operating,
      sub: revenuePercent !== null ? detailFinance.ofRevenue(revenuePercent) : yearOf(operating),
    },
    { key: 'netIncome', label: detailFinance.netIncome, value: net, sub: yearOf(net) },
    {
      key: 'liabilities',
      label: detailFinance.liabilities,
      value: liabilities,
      sub:
        assets && assetsPercent !== null
          ? detailFinance.ofAssets(assetsPercent)
          : yearOf(liabilities),
    },
  ];
  const present = all.filter((item): item is AnnualRevenue | FinancialAmount => item !== null);
  const latestYear = Math.max(...present.map((item) => item.fiscalYear));
  const shownCount = stats.filter((stat) => stat.value).length;
  const years = [...new Set(present.map((item) => item.fiscalYear))].sort((a, b) => b - a);
  const scopes = [
    ...new Set(
      [operating, net, assets, liabilities]
        .filter((item): item is FinancialAmount => item !== null)
        .map((item) => detailFinance.scope[item.statementScope]),
    ),
  ];
  const sources = [
    ...new Map(present.map((item) => [item.sourceUrl, item.sourceName] as const)).entries(),
  ];

  const toggle = (
    <button
      type="button"
      data-testid="detail-finance-toggle"
      aria-expanded={!hidden}
      aria-controls="detail-finance-body"
      aria-label={hidden ? detailFinance.showAria : detailFinance.hideAria}
      onClick={() => {
        const next = !hidden;
        setHidden(next);
        writeHidden(next);
      }}
      style={{
        marginLeft: 'auto',
        border: `1px solid ${accent.border}`,
        background: accent.soft,
        color: accent.text,
        borderRadius: radius.controlSm,
        padding: '3px 10px',
        fontSize: typography.fontSizeSecondary - 1,
        fontWeight: 500,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
      }}
    >
      {hidden ? detailFinance.show : detailFinance.hide}{' '}
      <span aria-hidden="true">{hidden ? '▾' : '▴'}</span>
    </button>
  );

  return (
    <section
      aria-labelledby={headingId}
      data-testid="detail-finance"
      data-state={hidden ? 'hidden' : 'open'}
      style={sectionStyle}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {bar}
        {heading}
        <span
          style={{
            fontSize: detailLayout.smallFont,
            fontWeight: 600,
            color: accent.text,
            background: accent.softDeep,
            borderRadius: radius.tag,
            padding: '2px 8px',
          }}
        >
          {detailFinance.tag}
        </span>
        {hidden ? (
          <span
            data-testid="detail-finance-hidden-summary"
            style={{ color: colors.textDimmed, fontSize: typography.fontSizeSecondary - 1 }}
          >
            {detailFinance.hiddenSummary(latestYear, shownCount)}
          </span>
        ) : null}
        {toggle}
      </div>
      {hidden ? null : (
        <div id="detail-finance-body" style={{ display: 'grid', gap: 10 }}>
          <dl
            style={{
              display: 'grid',
              // #1024: 네 칸 한 줄(반 폭에서도 나란히).
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: 0,
              margin: 0,
            }}
          >
            {stats.map((stat, index) => (
              <div
                key={stat.key}
                data-testid={`detail-finance-${stat.key}`}
                style={{
                  padding: '0 8px',
                  paddingLeft: index === 0 ? 0 : 8,
                  minWidth: 0,
                  borderLeft: index === 0 ? 'none' : `1px solid ${detailTheme.border}`,
                  display: 'grid',
                  gap: 2,
                }}
              >
                <dt style={{ color: colors.textDimmed, fontSize: detailLayout.smallFont }}>
                  {stat.label}
                </dt>
                <dd style={{ margin: 0, display: 'grid', gap: 2 }}>
                  <strong
                    style={{
                      fontSize: 18,
                      fontWeight: 700,
                      letterSpacing: -0.4,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {stat.value ? formatKrwShort(stat.value.amountKrw) : detailFinance.missing}
                  </strong>
                  {stat.sub ? (
                    <span style={{ color: colors.textSecondary, fontSize: detailLayout.smallFont }}>
                      {stat.sub}
                    </span>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>
          <div
            data-testid="detail-finance-source"
            style={{ color: colors.textDimmed, fontSize: detailLayout.smallFont }}
          >
            {[
              ...years.map(detailFinance.fiscalYear),
              ...scopes,
              ...(assets ? [detailFinance.assets(formatKrwShort(assets.amountKrw))] : []),
            ].join(' · ')}{' '}
            · {detailFinance.source}{' '}
            {sources.map(([url, name], index) => (
              <span key={url}>
                {index > 0 ? ' · ' : null}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {name} <span aria-hidden="true">↗</span>
                </a>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
