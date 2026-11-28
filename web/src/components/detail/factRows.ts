// 담당자가 확인한 것(#997, PM 결정 2026-11-29)의 계산과 저장 도우미. 화면 부품 세 곳이 같이 쓴다:
//   기록 남기기 칸 "이번에 알아낸 것"(LearnedFactsAsk) · 한눈에 주황 알림(PendingFactsAlert) · 왜 이 회사인가 묶음(StaffFacts)
// 서버 값만 쓴다(지어내지 않는다): 이름은 질문 파일의 짧은 이름(keyword), 없으면 질문 글. 값은 서버가 준 보기 글.
// 결정을 보낼 때 answerId는 언제나 통화에서 **들은 답**(heardAnswerId)이다. 고친 값은 correctedAnswerId로 따로 보낸다.
import { useState } from 'react';
import { ApiError } from '../../api/client';
import { postLearnedFacts, postMemoFacts } from '../../api/learnedFacts';
import type { LearnedFactDecisionInput, MemoFactInput } from '../../api/learnedFacts';
import type { LearnedFactDecision, LearnedFactView, MemoFactView } from '../../api/types';
import { errorTexts, learnedFactTexts as texts, quickRecordTexts } from '../../labels/ko';
import { formatMonthDay } from '../../utils/time';
import { useFrame } from '../frame/FrameContext';

/** 활동 이력("기록" 칸)의 줄 하나를 가리키는 값(/activity의 recordKind · recordId). */
export interface RecordTarget {
  recordKind: 'NOTE' | 'OUTCOME';
  recordId: string;
}

/** 활동 이력 줄의 id. "기록 보기 →" · "기록 ↓" · "메모 보기 →"가 이 줄로 간다. */
export function recordLineId(target: RecordTarget): string {
  return `timeline-record-${target.recordKind}-${target.recordId}`;
}

/** 줄 이름: 질문 파일의 짧은 이름("지금 도금 방식"), 없으면 질문 글. */
export function factName(fact: LearnedFactView): string {
  return fact.keyword?.trim() || fact.question;
}

/** "지금 도금 방식 외주 줌"(기업 정보에 보일 값). */
export function factLine(fact: LearnedFactView): string {
  return texts.line(factName(fact), fact.answer);
}

/** "지금 도금 방식 외주 줌"(통화에서 들은 답). 결정 전 줄은 보일 값과 같다. */
export function heardLine(fact: LearnedFactView): string {
  return texts.line(factName(fact), fact.heardAnswer);
}

/** "11/7 통화". 종류를 모르면 날짜만. */
export function heardOnOf(fact: LearnedFactView): string {
  return texts.heardOn(
    formatMonthDay(fact.day) ?? fact.day,
    fact.method ? quickRecordTexts.kindLabels[fact.method] : null,
  );
}

/** "11/12 메모" · "11/12 접촉 메모". */
export function memoOnOf(fact: MemoFactView): string {
  return texts.heardOn(formatMonthDay(fact.day) ?? fact.day, texts.memoKind[fact.sourceRecordKind]);
}

/** 그 답을 들은 접촉 기록. */
export function recordOf(fact: LearnedFactView): RecordTarget {
  return { recordKind: 'OUTCOME', recordId: fact.recordId };
}

/** 그 글의 근거 메모. */
export function memoSourceOf(fact: MemoFactView): RecordTarget {
  return { recordKind: fact.sourceRecordKind, recordId: fact.sourceRecordId };
}

/** 줄을 가르는 값(같은 질문은 목록에 한 번만 온다). */
export function factKeyOf(fact: LearnedFactView): string {
  return `${fact.questionId}:${fact.heardAnswerId}`;
}

export interface FactBuckets {
  /** 올린 것(기업 정보에 보인다). */
  shown: LearnedFactView[];
  /** 아직 정하지 않은 것. */
  pending: LearnedFactView[];
  /** 올리지 않은 것. */
  hidden: LearnedFactView[];
}

export function splitFacts(facts: readonly LearnedFactView[]): FactBuckets {
  return {
    shown: facts.filter((fact) => fact.decision === 'SHOWN'),
    pending: facts.filter((fact) => fact.decision == null),
    hidden: facts.filter((fact) => fact.decision === 'HIDDEN'),
  };
}

/** 그 줄의 결정 하나(올리기 · 안 올림 · 내리기). 고친 값 없이 보낸다(들은 답 그대로). */
export function decisionOf(
  fact: LearnedFactView,
  decision: LearnedFactDecision,
): LearnedFactDecisionInput {
  return { questionId: fact.questionId, answerId: fact.heardAnswerId, decision };
}

/**
 * [고치기]에서 고른 보기로 보낼 결정. 들은 답과 같은 보기를 고르면 고침을 되돌린다
 * (correctedAnswerId 없이 SHOWN — 서버는 들은 답과 같은 고친 값을 400으로 돌려보낸다).
 */
export function correctionOf(fact: LearnedFactView, pickedId: string): LearnedFactDecisionInput {
  return pickedId === fact.heardAnswerId
    ? decisionOf(fact, 'SHOWN')
    : { ...decisionOf(fact, 'SHOWN'), correctedAnswerId: pickedId };
}

/** 올린 글 하나를 그대로 두거나(고쳐 쓰기 · 다시 올리기) 내릴 때 보낼 항목. 근거는 처음 그대로여야 한다. */
export function memoItemOf(
  fact: MemoFactView,
  decision: LearnedFactDecision,
  text: string = fact.text,
): MemoFactInput {
  return {
    factKey: fact.factKey,
    text,
    sourceRecordKind: fact.sourceRecordKind,
    sourceRecordId: fact.sourceRecordId,
    decision,
  };
}

export interface FactSaveError {
  /** 어느 줄(또는 단추)의 저장이었나. */
  key: string;
  text: string;
  /** 그 사이 답이 바뀌어(409) 상세를 다시 읽어야 하는가. */
  stale: boolean;
}

/** 서버가 준 쉬운 말을 그대로 쓴다: 칸별 이유가 있으면 그 첫 이유, 없으면 오류 문장. */
function failureText(caught: unknown): string {
  if (!(caught instanceof ApiError)) return errorTexts.network;
  return caught.body.fields?.[0]?.message ?? caught.body.message;
}

function isStale(caught: unknown): boolean {
  return (
    caught instanceof ApiError && (caught.status === 409 || caught.body.kind === 'STALE_VALUE')
  );
}

/**
 * 알아낸 것 · 메모 사실 저장. 한 번에 한 저장만 한다(busy에 그 줄의 key).
 * 성공하면 응답의 목록 전체를 부모에게 넘기고 true, 실패하면 이유를 error에 두고 false를 준다
 * (오류를 성공처럼 넘기지 않는다). 보기 전용 · 담당자 미선택이면 보내지 않는다.
 */
export function useFactSave(
  oppId: string,
  handlers: {
    onLearnedSaved?: (list: LearnedFactView[]) => void;
    onMemoSaved?: (list: MemoFactView[]) => void;
  },
) {
  const { staffKey, canRecord } = useFrame();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<FactSaveError | null>(null);
  const canSave = canRecord && Boolean(staffKey);

  async function run(key: string, send: (staff: string) => Promise<void>): Promise<boolean> {
    if (!canSave || !staffKey || busy !== null) return false;
    setBusy(key);
    setError(null);
    try {
      await send(staffKey);
      return true;
    } catch (caught) {
      const stale = isStale(caught);
      setError({
        key,
        stale,
        text: stale ? texts.stale : `${texts.saveFailed} (${failureText(caught)})`,
      });
      return false;
    } finally {
      setBusy(null);
    }
  }

  return {
    busy,
    error,
    canSave,
    clearError: () => setError(null),
    /** [다시 읽기]: 알림 줄을 지우고 부모에게 상세를 다시 읽게 알린다. 다시 읽을 길이 없으면 undefined. */
    reloadWith: (onReload: (() => void) | undefined) =>
      onReload
        ? () => {
            setError(null);
            onReload();
          }
        : undefined,
    saveLearned: (key: string, decisions: LearnedFactDecisionInput[]) =>
      run(key, async (staff) => {
        const envelope = await postLearnedFacts(oppId, decisions, staff);
        handlers.onLearnedSaved?.(envelope.data.learnedFacts);
      }),
    saveMemo: (key: string, items: MemoFactInput[]) =>
      run(key, async (staff) => {
        const envelope = await postMemoFacts(oppId, items, staff);
        handlers.onMemoSaved?.(envelope.data.memoFacts);
      }),
  };
}
