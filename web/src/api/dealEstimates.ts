// 예상 거래 금액과 영업 실적 숫자(#1025, PM 결정 2026-11-30. 계약 C1
// `GET · POST /opportunities/{oppId}/deal-estimates` · `DELETE …/deal-estimates/{estimateId}` · `GET /deal-numbers`).
// client.ts(경계 파일)는 고치지 않고 request만 가져다 쓴다. 필드 이름은 계약 모양 그대로(camelCase).
// 금액은 담당자가 기업 상세 [예상 거래]에 직접 적은 추정이다. 프로그램은 단가 · 견적 금액을 정해 주지 않고,
// 빼기(이익)와 성사율 곱하기(기대값)만 한다. 금액 단위는 모두 만 원이고 단가만 원이다.
// 이 값은 화면에만 보인다: 영업 코치 · AI 분석 · 엑셀 · 회사별 보고서로 넘기지 않는다.
import { request } from './client';
import type { AnalysisPeriod } from './salesAnalysis';
import type { SalesStep } from './types';

/** 단가 단위(C0 dealPriceUnit): kg당 / 개당 / ㎡당 / 로트당. */
export type DealPriceUnit = 'KG' | 'PIECE' | 'SQM' | 'LOT';
export const DEAL_PRICE_UNITS: readonly DealPriceUnit[] = ['KG', 'PIECE', 'SQM', 'LOT'];

/** 서버가 받는 칸 한도(계약 C1 요청 칸). 입력 실수를 걸러 내는 한도이지 판단 기준이 아니다. */
export const DEAL_AMOUNT_MAX_MANWON = 9_999_999;
export const DEAL_UNIT_PRICE_MAX_WON = 999_999_999;
export const DEAL_BASIS_NOTE_MAX_LENGTH = 60;

/** 금액 한 줄. profitManwon · marginPercent는 원가를 적었을 때만 있다(서버가 빼서 준다). */
export interface DealEstimate {
  estimateId: string;
  revenueManwon: number;
  costManwon: number | null;
  profitManwon: number | null;
  marginPercent: number | null;
  unitPriceWon: number | null;
  unitPriceUnit: DealPriceUnit | null;
  basisNote: string | null;
  staffKey: string;
  staffName: string | null;
  createdAt: string;
}

/** 성사율: 그 단계까지 갔고 결과가 난 회사 수(closed)와 그 가운데 성사(won). ratio가 null이면 판단 보류(표본 부족). */
export interface DealWinRate {
  won: number;
  closed: number;
  ratio: number | null;
}

export interface DealEstimates {
  /** 지우지 않은 가장 최근 줄. 아직 안 적었으면 null. */
  current: DealEstimate | null;
  /** current를 뺀 나머지, 최근 것부터. */
  history: DealEstimate[];
  stage: {
    /** 큰 단계. 영업 기록이 없으면 null. */
    status: string | null;
    /** 지금 세부 단계. 성사 · 거절 · 보류 · 기록 없음이면 null. */
    salesStep: SalesStep | null;
    winRate: DealWinRate | null;
  };
  /** current와 성사율 ratio가 둘 다 있을 때만. */
  expected: { revenueManwon: number; profitManwon: number | null } | null;
  /** 영업 분석 합계에 드는 회사인가(접촉을 시작했고 진행 중). */
  inPipeline: boolean;
}

/** 적을 값. 꼭 적는 것은 예상 연 매출 하나. 단가를 적으면 단위도 꼭 고른다. */
export interface DealEstimateInput {
  revenueManwon: number;
  costManwon?: number | null;
  unitPriceWon?: number | null;
  unitPriceUnit?: DealPriceUnit | null;
  basisNote?: string | null;
}

function estimatesPath(oppId: string): string {
  return `/opportunities/${encodeURIComponent(oppId)}/deal-estimates`;
}

/** 읽기. 보기 전용 · 담당자 미선택도 읽을 수 있다. */
export function getDealEstimates(oppId: string, signal?: AbortSignal) {
  return request<DealEstimates>(estimatesPath(oppId), { signal });
}

/** 적기 · 고치기. 고칠 때도 새 줄이 쌓이고 앞의 줄은 history로 남는다. 보기 전용은 403, 칸 오류는 400(fields). */
export function postDealEstimate(oppId: string, input: DealEstimateInput, staffKey: string) {
  return request<DealEstimates>(estimatesPath(oppId), { method: 'POST', body: input, staffKey });
}

/** 잘못 적은 줄 지우기(숨김). 지금 값을 지우면 그 앞의 줄이 지금 값이 된다. 이미 없으면 404. */
export function deleteDealEstimate(oppId: string, estimateId: string, staffKey: string) {
  return request<DealEstimates>(`${estimatesPath(oppId)}/${encodeURIComponent(estimateId)}`, {
    method: 'DELETE',
    staffKey,
  });
}

export interface DealStepRow {
  step: SalesStep;
  companyCount: number;
  filledCount: number;
  revenueManwon: number;
  profitManwon: number;
  winRate: DealWinRate;
  /** 성사율이 판단 보류면 둘 다 null. */
  expectedRevenueManwon: number | null;
  expectedProfitManwon: number | null;
}

export interface DealNumbers {
  asOf: string;
  basis: {
    /** 새 영업기회로 세는 세부 단계(수요 확인). */
    opportunityStep: SalesStep;
    minSampleForRatio: number;
    closedWindowDays: number;
    periodFrom: string | null;
    periodTo: string | null;
  };
  newOpportunities: {
    thisMonth: number;
    lastMonth: number;
    /** 기간을 주지 않으면 null. */
    inPeriod: number | null;
    /** from · to를 둘 다 줬을 때만(바로 앞의 같은 길이 기간). */
    previousPeriod: number | null;
    /** 이번 달 포함 최근 6달, 오래된 달부터. month는 "YYYY-MM". */
    monthly: { month: string; count: number }[];
  };
  /** 진행 중 회사의 합계. 금액 합계와 성사율은 기간과 상관없이 지금 기준이다. */
  pipeline: {
    companyCount: number;
    filledCount: number;
    revenueManwon: number;
    /** 원가를 적은 회사만 더한 값. */
    profitManwon: number;
    profitFilledCount: number;
    expectedRevenueManwon: number;
    expectedProfitManwon: number;
    /** 성사율이 판단 보류라 기대값에 넣지 못한 회사 수와 그 예상 매출. */
    heldOutCount: number;
    heldOutRevenueManwon: number;
    bySalesStep: DealStepRow[];
    /** 금액을 안 적은 진행 중 회사, 최근 접촉 순. */
    missing: { oppId: string; name: string }[];
  };
  onHold: { companyCount: number; filledCount: number; revenueManwon: number };
  /** 성사한 회사에 적혀 있는 금액(실제 매출이 아니라 추정). */
  won: { companyCount: number; filledCount: number; revenueManwon: number; profitManwon: number };
  /** 금액이 적혀 있는 모든 회사의 지금 값. 영업 홈 표의 열이 쓴다. */
  estimates: { oppId: string; revenueManwon: number }[];
}

/** 영업 실적 숫자. 기간은 새 영업기회의 inPeriod · previousPeriod에만 쓰인다. 읽기 전용이라 누구나 읽는다. */
export function getDealNumbers(signal?: AbortSignal, period?: AnalysisPeriod | null) {
  const query = new URLSearchParams();
  if (period?.from) query.set('from', period.from);
  if (period?.to) query.set('to', period.to);
  const search = query.toString();
  return request<DealNumbers>(`/deal-numbers${search ? `?${search}` : ''}`, { signal });
}

/**
 * 금액을 적거나 지우면 창(window)에 알린다. 같은 화면의 다른 칸(영업 홈 숫자 칸 · 표의 열)이 듣고 다시 읽는다
 * (일정의 SCHEDULE_CHANGED_EVENT와 같은 방식).
 */
export const DEAL_ESTIMATE_CHANGED_EVENT = 'geosan:deal-estimate-changed';
