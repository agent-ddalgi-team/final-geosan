// 영업 코치(#742, 계약 C1 `POST /opportunities/{oppId}/assistant/coach`).
// 저장 전 접촉 메모 하나와 그 회사의 지난 기록을 서버가 이름·전화를 지운 사본으로 AI에 보내 정리해 준다.
// 읽기 전용이다: 저장은 담당자가 [이대로 저장]을 누를 때 화면이 기존 /outcomes·/notes를 부른다.
// client.ts·types.ts(경계 파일)는 고치지 않고 request만 가져다 쓴다. 필드 이름은 계약 모양 그대로(camelCase).
import { ASSISTANT_TIMEOUT_MS } from './assistant';
import { request } from './client';
import type { ContactMethod, SalesStep } from './types';

export interface CoachAnswer {
  questionId: string;
  /** 고정 보기 질문은 보기 id 하나, 공정·산업 질문은 여러 개. */
  answerIds: string[];
  /** 근거가 된 메모 구절(지운 사본에서 딴 것). 일정에서 채운 "다음 할 일"은 빈 글. */
  quote: string;
  /** AI = 미리 채우고 "AI가 채움" 표시, SUGGEST = 제안으로만 보이고 미리 고르지 않는다. */
  fill: 'AI' | 'SUGGEST';
}

/** (#915) 코치가 함께 본 비슷한 성사 회사(공정·산업이 겹치는 곳). */
export interface CoachSimilarCase {
  oppId: string;
  name: string;
  sharedProcesses: string[];
  sharedIndustries: string[];
}

/** (#915) 비슷한 성사 사례를 근거로 한 제안 한 줄. */
export interface CoachSimilarAdvice {
  oppId: string;
  name: string;
  text: string;
}

/** (#916) 코치가 찾아본 것 하나. label은 "A정밀 기준, 공정·산업이 겹치는 거절 회사 2곳"처럼 한 줄. */
export interface CoachLookup {
  tool: string;
  label: string;
}

export interface CoachResult {
  answers: CoachAnswer[];
  /**
   * 다음 일정(할 일은 "다음 할 일은?"의 보기 id). 날짜를 못 읽었으면 date가 null.
   * (#1004) note = 이 일정의 내용으로 쓸 짧은 한 문장("샘플 결과 설명하러 방문"). 메모에 없으면 null이고,
   * 옛 서버 응답에는 칸이 없을 수 있다(없으면 null처럼 다룬다). 날짜가 null이어도 올 수 있다.
   */
  nextSchedule: { actionId: string; date: string | null; note?: string | null } | null;
  /** 지난 기록을 짚는 피드백 0~3줄. */
  feedback: string[];
  /** (#750) 같은 호출에서 받은 다음 통화에 물어볼 것 0~3줄. [이대로 저장] 때 CALL_PREP로 남긴다. */
  nextCall: string[];
  summary: string;
  /** 규칙으로 계산한 빠진 필수 질문(AI 아님). 질문 파일 순서. */
  missingRequired: string[];
  stepBefore: SalesStep;
  stepAfter: SalesStep;
  aiGenerated: true;
  removedNames: number;
  removedContacts: number;
  /** (#915) 함께 본 비슷한 성사 회사(고른 순서). 사례가 없으면 빈 목록. */
  similarCases: CoachSimilarCase[];
  /** (#915) 그 사례에서 온 제안 0~2줄. 보여 주기만 하고 저장하지 않는다. */
  similarAdvice: CoachSimilarAdvice[];
  /** (#916) 코치가 도구로 찾아본 것(부른 순서). 찾아보지 않았으면 빈 목록. */
  lookups: CoachLookup[];
}

export function postCoach(
  oppId: string,
  body: { memo: string; method: ContactMethod; attemptedAt?: string },
  staffKey: string,
) {
  return request<CoachResult>(`/opportunities/${encodeURIComponent(oppId)}/assistant/coach`, {
    method: 'POST',
    body,
    staffKey,
    timeoutMs: ASSISTANT_TIMEOUT_MS,
  });
}
