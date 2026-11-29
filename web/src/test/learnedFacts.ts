// 시험 도우미(#997): 알아낸 것 · 메모 사실의 가짜 응답 한 줄. 칸 이름과 모양은 약속 명세
// (contracts/openapi.json LearnedFactView · MemoFactView)와 같다. 회사 · 사람 · 글은 지어낸 것이다.
import type { LearnedFactView, MemoFactView, SalesQuestions } from '../api/types';

/** 통화(11/7)에서 들은 "지금 도금 방식 — 외주 줌". 결정 전. */
export function learnedFact(overrides: Partial<LearnedFactView> = {}): LearnedFactView {
  return {
    questionId: 'PLATING_NOW',
    question: '지금 도금은 어떻게 하나요?',
    keyword: '지금 도금 방식',
    answerId: 'OUTSOURCED',
    answer: '외주 줌',
    corrected: false,
    heardAnswerId: 'OUTSOURCED',
    heardAnswer: '외주 줌',
    day: '2026-11-07',
    method: 'CALL',
    recordId: 'outcome-1107',
    staffKey: 'park-lee',
    staffName: '영업 담당',
    decision: null,
    decidedAt: null,
    decidedBy: null,
    ...overrides,
  };
}

/** 메모(11/12)에서 뽑아 올린 글. 지금 올라 있다. */
export function memoFact(overrides: Partial<MemoFactView> = {}): MemoFactView {
  return {
    factKey: 'mfact-1',
    text: '12월에 2호기 증설 예정',
    sourceRecordKind: 'NOTE',
    sourceRecordId: 'note-1112',
    day: '2026-11-12',
    edited: false,
    staffKey: 'park-lee',
    staffName: '영업 담당',
    decidedAt: '2026-11-12T05:00:00Z',
    ...overrides,
  };
}

/** 꼬리 질문 묶음: 단계별 사실 질문 둘(고칠 보기 목록에 쓴다). */
export const FACT_QUESTIONS: SalesQuestions = {
  version: 1,
  steps: [
    { code: 'NOT_REACHED', label: '연결 전', stage: 'IN_PROGRESS' },
    { code: 'REACHED', label: '연결됨', stage: 'IN_PROGRESS' },
    { code: 'DEMAND_CONFIRMED', label: '수요 확인', stage: 'IN_PROGRESS' },
  ],
  questions: [
    {
      questionId: 'PLATING_NOW',
      text: '지금 도금은 어떻게 하나요?',
      step: 'REACHED',
      coach: { fill: 'AI', required: true, keyword: '지금 도금 방식' },
      answers: [
        { answerId: 'IN_HOUSE', label: '직접 함' },
        { answerId: 'OUTSOURCED', label: '외주 줌' },
        { answerId: 'UNKNOWN', label: '모름' },
      ],
    },
    {
      questionId: 'SWITCH_INTENT',
      text: '외주처를 바꿀 생각이 있나요?',
      step: 'REACHED',
      coach: { fill: 'AI', required: false, keyword: '외주처 바꿀 생각' },
      answers: [
        { answerId: 'YES', label: '있음' },
        { answerId: 'NO', label: '없음' },
      ],
    },
  ],
};
