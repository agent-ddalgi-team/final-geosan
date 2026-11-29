// 영업 홈이 영업 실적 숫자(#1025, GET /deal-numbers)를 한 번 읽어 숫자 네 칸(DealTiles)과 진행 중인 회사 표의
// "예상 연 매출" 열이 함께 쓰게 한다(같은 요청을 두 번 보내지 않는다). 기간 없이 읽는다.
// 곁들이는 값이다: 읽는 중이거나 못 읽었으면 null을 돌려주고, 쓰는 쪽은 그 칸 · 그 열을 그리지 않는다.
// 숫자를 지어내지 않고, 영업 홈 전체를 오류로 만들지 않는다.
// 금액을 적거나 지웠다는 알림(DEAL_ESTIMATE_CHANGED_EVENT)이 오거나 reloadKey가 바뀌면 다시 읽는다.
// 다시 읽는 동안에는 앞의 값을 그대로 보이고(열이 깜박이지 않게), 다시 읽기가 실패하면 그때 지운다.
import { useEffect, useState } from 'react';
import { DEAL_ESTIMATE_CHANGED_EVENT, getDealNumbers } from '../../api/dealEstimates';
import type { DealNumbers } from '../../api/dealEstimates';

/** 모양이 다른 응답(옛 서버 등)은 성공으로 치지 않는다. */
function isDealNumbers(value: unknown): value is DealNumbers {
  const data = value as Partial<DealNumbers> | null | undefined;
  return Boolean(
    data &&
    data.basis &&
    data.newOpportunities &&
    data.pipeline &&
    typeof data.pipeline.revenueManwon === 'number' &&
    Array.isArray(data.estimates),
  );
}

/**
 * 표의 열이 쓰는 모양: { 회사 번호: 지금 예상 연 매출(만 원) }. 못 읽었으면 null(열을 그리지 않는다).
 */
export function estimatesByOpp(data: DealNumbers | null): Record<string, number> | null {
  if (!data) return null;
  const map: Record<string, number> = {};
  for (const row of data.estimates) map[row.oppId] = row.revenueManwon;
  return map;
}

export function useDealNumbers(reloadKey: number | string = 0): DealNumbers | null {
  const [data, setData] = useState<DealNumbers | null>(null);
  const [changed, setChanged] = useState(0);

  useEffect(() => {
    const onChanged = () => setChanged((n) => n + 1);
    window.addEventListener(DEAL_ESTIMATE_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DEAL_ESTIMATE_CHANGED_EVENT, onChanged);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getDealNumbers(controller.signal)
      .then((envelope) => {
        if (controller.signal.aborted) return;
        setData(isDealNumbers(envelope.data) ? envelope.data : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setData(null);
      });
    return () => controller.abort();
  }, [reloadKey, changed]);

  return data;
}
