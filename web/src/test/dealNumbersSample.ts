// 영업 실적 숫자 시험에 쓰는 가상 응답(#1025, GET /deal-numbers). 회사 이름·금액 모두 가상이고 사람 이름·연락처는 없다.
// 숫자는 PM이 승인한 시안의 예시와 같다(진행 중 12곳 · 예상 매출 6.5억 · 기대 매출 1.9억 · 기대 이익 3,646만).
// 방문·샘플 단계는 표본(6곳)이 기준(10곳)보다 적어 성사율이 판단 보류이고 기대값에서 빠진다.
import type { DealNumbers } from '../api/dealEstimates';

export const DEAL_NUMBERS_SAMPLE: DealNumbers = {
  asOf: '2026-11-30T09:00:00+09:00',
  basis: {
    opportunityStep: 'DEMAND_CONFIRMED',
    minSampleForRatio: 10,
    closedWindowDays: 365,
    periodFrom: null,
    periodTo: null,
  },
  newOpportunities: {
    thisMonth: 4,
    lastMonth: 2,
    inPeriod: null,
    previousPeriod: null,
    monthly: [
      { month: '2026-06', count: 1 },
      { month: '2026-07', count: 2 },
      { month: '2026-08', count: 1 },
      { month: '2026-09', count: 3 },
      { month: '2026-10', count: 2 },
      { month: '2026-11', count: 4 },
    ],
  },
  pipeline: {
    companyCount: 12,
    filledCount: 9,
    revenueManwon: 65000,
    profitManwon: 12600,
    profitFilledCount: 7,
    expectedRevenueManwon: 19040,
    expectedProfitManwon: 3646,
    heldOutCount: 2,
    heldOutRevenueManwon: 17000,
    bySalesStep: [
      {
        step: 'REACHED',
        companyCount: 3,
        filledCount: 1,
        revenueManwon: 5000,
        profitManwon: 1000,
        winRate: { won: 5, closed: 22, ratio: 0.23 },
        expectedRevenueManwon: 1150,
        expectedProfitManwon: 230,
      },
      {
        step: 'DEMAND_CONFIRMED',
        companyCount: 4,
        filledCount: 3,
        revenueManwon: 19000,
        profitManwon: 3600,
        winRate: { won: 4, closed: 13, ratio: 0.31 },
        expectedRevenueManwon: 5890,
        expectedProfitManwon: 1116,
      },
      {
        step: 'MATERIAL_QUOTE',
        companyCount: 3,
        filledCount: 3,
        revenueManwon: 24000,
        profitManwon: 4600,
        winRate: { won: 5, closed: 10, ratio: 0.5 },
        expectedRevenueManwon: 12000,
        expectedProfitManwon: 2300,
      },
      {
        step: 'VISIT_SAMPLE',
        companyCount: 2,
        filledCount: 2,
        revenueManwon: 17000,
        profitManwon: 3400,
        winRate: { won: 3, closed: 6, ratio: null },
        expectedRevenueManwon: null,
        expectedProfitManwon: null,
      },
    ],
    missing: [
      { oppId: 'opp-g', name: 'G정공(가상)' },
      { oppId: 'opp-s', name: 'S금속(가상)' },
      { oppId: 'opp-h', name: 'H테크(가상)' },
    ],
  },
  onHold: { companyCount: 2, filledCount: 1, revenueManwon: 8000 },
  won: { companyCount: 4, filledCount: 3, revenueManwon: 21000, profitManwon: 4100 },
  estimates: [
    { oppId: 'opp-k', revenueManwon: 8000 },
    { oppId: 'opp-r', revenueManwon: 5000 },
  ],
};

/** 견본에서 몇 칸만 바꾼 응답. 묶음(pipeline 등)은 통째로 바꾼다. */
export function dealNumbersWith(overrides: Partial<DealNumbers>): DealNumbers {
  return { ...DEAL_NUMBERS_SAMPLE, ...overrides };
}
