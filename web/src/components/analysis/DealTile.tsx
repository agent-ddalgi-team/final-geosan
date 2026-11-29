// 영업 실적 숫자 한 칸(#1025, PM이 고른 시안 2026-11-30): 작은 이름 · 큰 숫자 · 작은 풀이 한 줄.
// 영업 분석 "영업기회 · 예상 매출"의 다섯 칸과 영업 홈의 네 칸이 같은 모양을 쓴다.
// 숫자는 받은 글 그대로 그린다(여기서 계산하지 않는다). 맨 앞 칸만 강조 연한 바탕이고, 색만으로 알리지 않게 이름이 늘 함께 있다.
import type { CSSProperties, ReactNode } from 'react';
import { LIST_PATH } from '../../paths';
import { colors, dealNumbersTheme as theme, typography } from '../../theme/tokens';

/** 영업 분석 화면 주소. 영업 홈의 [영업 분석에서 자세히 →]가 쓴다. */
export const SALES_ANALYSIS_PATH = '/sales-analysis';

/** 기업 상세 "예상 거래" 칸의 자리 이름(주소 끝 #deal-estimate). */
export const DEAL_ESTIMATE_ANCHOR = 'deal-estimate';

/** 그 회사 기업 상세의 "예상 거래" 칸으로 가는 주소. */
export function dealEstimatePath(oppId: string): string {
  return `${LIST_PATH}/${encodeURIComponent(oppId)}#${DEAL_ESTIMATE_ANCHOR}`;
}

/**
 * 칸 묶음(ul)의 배치(다섯 칸용): 칸마다 기본 폭(basis)을 갖고 줄을 채운다. 좁으면 셋 + 둘로 나뉜다.
 * 칸에는 basis를 함께 준다.
 */
export const dealTileRow: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.tileGap,
};

/** 칸 묶음(ul)의 배치(네 칸용): 넓으면 한 줄, 좁으면 칸이 다음 줄로 내려간다. */
export const dealTileGrid: CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gridTemplateColumns: `repeat(auto-fit, minmax(${theme.tileMinWidth}px, 1fr))`,
  gap: theme.tileGap,
};

export default function DealTile({
  id,
  label,
  value,
  sub,
  accent = false,
  basis,
}: {
  /** 시험 · 꾸밈용 이름(data-testid="deal-tile-이름"). */
  id: string;
  label: string;
  value: string;
  /** 풀이 한 줄. 없으면 그 줄을 그리지 않는다. */
  sub?: ReactNode;
  /** 맨 앞 칸(새 영업기회)처럼 강조 연한 바탕으로 띄울 때. */
  accent?: boolean;
  /** 칸 묶음이 dealTileRow일 때 이 칸의 기본 폭(px). 줄에 남는 자리는 칸들이 나눠 채운다. */
  basis?: number;
}) {
  const tone = accent ? theme.accent : theme.plain;
  return (
    <li
      data-testid={`deal-tile-${id}`}
      data-accent={accent ? 'true' : undefined}
      style={{
        display: 'grid',
        gap: 2,
        alignContent: 'start',
        minWidth: 0,
        ...(basis ? { flex: `1 1 ${basis}px` } : {}),
        boxSizing: 'border-box',
        background: tone.bg,
        border: `1px solid ${tone.border}`,
        borderRadius: theme.tileRadius,
        padding: theme.tilePadding,
      }}
    >
      <span style={{ color: colors.textSecondary, fontSize: typography.fontSizeSecondary }}>
        {label}
      </span>
      <strong
        data-testid="deal-tile-value"
        style={{
          fontSize: theme.valueSize,
          fontWeight: 700,
          lineHeight: 1.25,
          fontVariantNumeric: 'tabular-nums',
          color: tone.value,
        }}
      >
        {value}
      </strong>
      {sub ? (
        <span
          data-testid="deal-tile-sub"
          style={{ color: colors.textDimmed, fontSize: typography.fontSizeSecondary }}
        >
          {sub}
        </span>
      ) : null}
    </li>
  );
}
