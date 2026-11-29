// 알아낸 것을 기업 정보에 올리기(#997, PM 결정 2026-11-29. 계약 C1
// `POST /opportunities/{oppId}/learned-facts` · `POST /opportunities/{oppId}/memo-facts`).
// client.ts(경계 파일)는 고치지 않고 request만 가져다 쓴다. 필드 이름은 계약 모양 그대로(camelCase).
// 두 창구 모두 저장만 한다(AI · 외부 호출 없음, 점수 · 영업 단계는 바뀌지 않는다). 기록 담당자만 쓸 수 있다(보기 전용은 403).
//   learned-facts  통화 · 메일 · 대면에서 고른 답을 올리기 · 안 올림 · 다른 보기로 고치기
//   memo-facts     메모 글에서 AI가 뽑은 사실을 올리기 · 글 고쳐 쓰기 · 내리기 · 다시 올리기
import { request } from './client';
import type { LearnedFactDecision, LearnedFactView, MemoFactView } from './types';

/** 결정 하나. answerId는 언제나 통화에서 **들은 답**(상세 learnedFacts의 heardAnswerId)이다. 고친 값이 아니다. */
export interface LearnedFactDecisionInput {
  questionId: string;
  answerId: string;
  decision: LearnedFactDecision;
  /** [고치기]: 그 질문의 보기 가운데 들은 답과 다른 것. SHOWN일 때만. 없으면 들은 답 그대로(고침 되돌리기). */
  correctedAnswerId?: string | null;
}

/** 저장 뒤의 목록 전체를 돌려준다. 409(kind STALE_VALUE)면 그 사이 답이 바뀐 것이라 상세를 다시 읽는다. */
export function postLearnedFacts(
  oppId: string,
  decisions: LearnedFactDecisionInput[],
  staffKey: string,
) {
  return request<{ learnedFacts: LearnedFactView[] }>(
    `/opportunities/${encodeURIComponent(oppId)}/learned-facts`,
    { method: 'POST', body: { decisions }, staffKey },
  );
}

/**
 * 올릴 글의 글자 상한. 서버는 접촉 한 줄 메모 상한(설정 records.memoLineMaxLength, 초기 100자)과 같은 값으로 검사한다.
 * 그 설정은 화면 설정 응답(/config/ui)에 실려 오지 않아 초기값을 쓴다. 설정이 더 작으면 서버가 400으로 알려 준다.
 */
export const MEMO_FACT_MAX_LENGTH = 100;

/** 올릴 글 하나. factKey가 없으면 새로 올리기, 있으면 올린 것을 고쳐 쓰기 · 내리기 · 다시 올리기. */
export interface MemoFactInput {
  factKey?: string | null;
  text: string;
  /** 근거가 된 메모: 활동 이력 줄의 recordKind · recordId(메모 읽기에 보낸 값 그대로). */
  sourceRecordKind: 'NOTE' | 'OUTCOME';
  sourceRecordId: string;
  decision: LearnedFactDecision;
}

/** 저장 뒤 지금 올라 있는 목록 전체를 돌려준다(내린 것은 목록에 없다). */
export function postMemoFacts(oppId: string, items: MemoFactInput[], staffKey: string) {
  return request<{ memoFacts: MemoFactView[] }>(
    `/opportunities/${encodeURIComponent(oppId)}/memo-facts`,
    { method: 'POST', body: { items }, staffKey },
  );
}
