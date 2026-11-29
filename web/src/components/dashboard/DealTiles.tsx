// 영업 홈 › 진행 중인 회사 표 바로 위 영업 실적 숫자 네 칸(#1025, PM이 고른 시안 2026-11-30).
//   이번 달 새 영업기회 "4건 · 지난달 2건 · 수요 확인까지 간 회사" | 진행 중 예상 매출 "6.5억 · 12곳 가운데 9곳이 적음"
//   | 기대 매출 "1.9억 · 예상 매출 × 단계별 성사율" | 기대 이익 "3,646만 · (매출 − 원가) × 성사율"
// 숫자는 서버가 준 값 그대로다(영업 분석 "영업기회 · 예상 매출" 카드와 같은 응답). AI를 쓰지 않는다.
// 곁들이는 칸이다: 값을 못 받았으면(읽는 중 · 읽기 실패) 아무것도 그리지 않는다. 영업 홈의 나머지 칸은 그대로다.
// 칸은 눌리지 않고, 줄 끝의 [영업 분석에서 자세히 →]만 영업 분석으로 간다. 좁으면 칸이 다음 줄로 내려간다.
import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { DealNumbers } from '../../api/dealEstimates';
import { dealNumbersTexts as t, labelFor, salesStepLabels } from '../../labels/ko';
import { accent, typography } from '../../theme/tokens';
import { formatManwon } from '../../utils/manwon';
import DealTile, { SALES_ANALYSIS_PATH, dealTileGrid } from '../analysis/DealTile';

export default function DealTiles({
  data,
  style,
}: {
  /** 영업 홈이 읽은 영업 실적 숫자. 못 읽었으면 null(아무것도 그리지 않는다). */
  data: DealNumbers | null;
  /** 놓이는 자리에 맞춘 바깥 여백 등. */
  style?: CSSProperties;
}) {
  if (!data) return null;
  const { newOpportunities: fresh, pipeline, basis } = data;
  return (
    // 숫자 칸들이 한 줄을 채우고 링크는 줄 끝에 붙는다. 좁아서 못 들어가면 링크만 아래 줄 오른쪽으로 내려간다.
    <section
      aria-label={t.homeLabel}
      data-testid="dashboard-deal-tiles"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        gap: '6px 12px',
        minWidth: 0,
        ...style,
      }}
    >
      {/* 칸 묶음이 넉넉한 폭(620)을 먼저 갖는다: 본문이 좁으면(코치 칸이 열린 노트북) 링크가 아래 줄로 내려가 칸이 좁아지지 않는다. */}
      <ul style={{ ...dealTileGrid, flex: '1 1 620px', minWidth: 0 }}>
        <DealTile
          id="home-new"
          accent
          label={t.homeNew}
          value={t.count(fresh.thisMonth)}
          sub={t.homeNewSub(fresh.lastMonth, labelFor(salesStepLabels, basis.opportunityStep))}
        />
        <DealTile
          id="home-revenue"
          label={t.homeRevenue}
          value={formatManwon(pipeline.revenueManwon)}
          sub={t.homeRevenueSub(pipeline.companyCount, pipeline.filledCount)}
        />
        <DealTile
          id="home-expected-revenue"
          label={t.homeExpectedRevenue}
          value={formatManwon(pipeline.expectedRevenueManwon)}
          // 성사율을 못 낸(판단 보류) 단계의 회사가 있으면 그만큼 빠졌다고 알린다.
          sub={
            pipeline.heldOutCount > 0
              ? t.homeExpectedHeldSub(pipeline.heldOutCount)
              : t.homeExpectedRevenueSub
          }
        />
        <DealTile
          id="home-expected-profit"
          label={t.homeExpectedProfit}
          value={formatManwon(pipeline.expectedProfitManwon)}
          sub={t.homeExpectedProfitSub}
        />
      </ul>
      <Link
        to={SALES_ANALYSIS_PATH}
        data-testid="dashboard-deal-link"
        style={{
          marginLeft: 'auto',
          whiteSpace: 'nowrap',
          color: accent.text,
          fontSize: typography.fontSizeSecondary,
        }}
      >
        {t.homeLink}
      </Link>
    </section>
  );
}
