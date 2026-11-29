// 메모 읽기(#720, PM 결정 2026-11-14): 방금 저장한 메모 줄 아래의 [AI가 메모 읽기 💰] 단추.
// 누르면 그 아래에 "AI가 메모에서 읽은 것 · 확인 전" + 한 줄 요약 + 제안 줄이 펴진다.
// 예: "공정: 아연도금 → 니켈도금 (메모: '니켈도금으로 바꾸고 싶다고 함') [반영]"
// 서버는 이름·전화를 지운 메모 사본만 AI에 보내고 아무 값도 바꾸지 않는다. 비용이 드는 일이라 저절로 부르지 않는다.
// [반영]은 새 창구가 아니라 기존 저장 창구를 그대로 부른다: 공정·다음 일정 = 영업 기록 저장, 산업 = 산업군 저장.
// 제안은 서버에 저장되지 않는다. 화면을 새로 고치면 사라지고, 다시 누르면 다시 받는다. 모달·서랍 없음.
// 알아낸 것(#997, PM 결정 2026-11-29): 제안 가운데 종류 FACT(메모에서 새로 알게 된 사실, 0~3개)는 값을 바꾸는 제안과
// 따로 "알아낸 것" 묶음으로 그린다. 줄마다 글 + 근거 구절 + [올리기][안 올림], 올리기 전에 [고쳐 쓰기]로 글을 다듬을 수 있다.
// [올리기]만 새 창구(POST /memo-facts)로 저장한다(읽은 메모가 근거). [안 올림]은 저장 없이 그 줄만 닫는다.
// FACT 줄은 [반영] 창구(영업 기록 · 산업군 저장)로 절대 보내지 않는다 — 아래 `isChange`로 종류를 갈라 그린다.
import { useState } from 'react';
import { Button, Input } from 'antd';
import { assistantConfigOf, postMemoRead } from '../../api/assistant';
import type { MemoChangeKind, MemoProposal, MemoReadAnswer } from '../../api/assistant';
import { ApiError, getActivity, postIndustries, postOutcome } from '../../api/client';
import { MEMO_FACT_MAX_LENGTH, postMemoFacts } from '../../api/learnedFacts';
import type { MemoFactView, OutcomeRecord, OutcomeRequest } from '../../api/types';
import PaidTag from '../common/PaidTag';
import { errorTexts, memoReadTexts as texts, recordsArea } from '../../labels/ko';
import { colors, radius, staffFact, statusPalette, typography, warn } from '../../theme/tokens';
import { formatMonthDay } from '../../utils/time';
import { useFrame } from '../frame/FrameContext';
import { findContact } from '../records/contactGuard';

/** AI에 보낼 때 이름 · 연락처를 지운 자리 표시(서버 geosan/evidence/contacts.py). 글에 남아 있으면 다듬으라고 알린다. */
const SCRUB_MARKS = ['[이름]', '[연락처 제거]'];

/** 값을 바꾸자는 제안(공정 · 산업 · 다음 일정). [반영]은 이 종류에만 있다. */
type ChangeProposal = MemoProposal & { kind: MemoChangeKind };

function isChange(proposal: MemoProposal): proposal is ChangeProposal {
  return (
    proposal.kind === 'PROCESS' || proposal.kind === 'INDUSTRY' || proposal.kind === 'NEXT_SCHEDULE'
  );
}

/** 알아낸 것 줄 하나의 상태(줄마다 따로 든다). */
interface FactRow {
  /** 올릴 글(담당자가 고쳐 쓸 수 있다). */
  text: string;
  editing: boolean;
  saving: boolean;
  /** 올렸다. */
  shown: boolean;
  /** [안 올림]으로 닫았다. */
  dismissed: boolean;
  error: string | null;
}

const NEW_ROW: Omit<FactRow, 'text'> = {
  editing: false,
  saving: false,
  shown: false,
  dismissed: false,
  error: null,
};

/** 방금 저장한 메모. 접촉 기록은 저장 응답에 기록 번호가 없어 저장 시각으로 활동 이력에서 찾는다. */
export type MemoTarget =
  { recordKind: 'NOTE'; recordId: string } | { recordKind: 'OUTCOME'; savedAt: string };

export interface MemoReadProps {
  oppId: string;
  target: MemoTarget | null;
  /** 지금 영업 단계·거절 이유(기존 저장 창구가 요구하는 값). */
  outcome: OutcomeRecord | null;
  /** 꼬리 질문 파일의 공정 확인 질문 id. 없으면 공정 제안은 반영할 수 없다. */
  processQuestionId: string | null;
  /** 반영이 끝나면 알린다. 영업 기록을 저장했으면 그 저장본을 함께 준다. */
  onApplied: (kind: MemoChangeKind, saved: OutcomeRecord | null) => void;
  /** #997 알아낸 것을 [올리기]로 올렸을 때 알린다(응답의 지금 올라 있는 목록 전체). */
  onFactsSaved?: (list: MemoFactView[]) => void;
}

const secondary = { color: colors.textSecondary, fontSize: typography.fontSizeSecondary } as const;

async function resolveRecordId(oppId: string, target: MemoTarget): Promise<string | null> {
  if (target.recordKind === 'NOTE') return target.recordId;
  const items = (await getActivity(oppId)).data.filter(
    (item) => item.recordKind === 'OUTCOME' && item.recordId && !item.cancelled,
  );
  const exact = items.find(
    (item) => new Date(item.at).getTime() === new Date(target.savedAt).getTime(),
  );
  return exact?.recordId ?? null;
}

function lineText(proposal: ChangeProposal): string {
  const after =
    proposal.kind === 'NEXT_SCHEDULE'
      ? `${formatMonthDay(proposal.date) ?? proposal.date ?? ''} ${proposal.after.join(', ')}`.trim()
      : proposal.after.join(', ');
  return `${texts.kindLabel[proposal.kind]}: ${texts.change(proposal.before.join(', '), after)}`;
}

export default function MemoRead({
  oppId,
  target,
  outcome,
  processQuestionId,
  onApplied,
  onFactsSaved,
}: MemoReadProps) {
  const { config, staffKey, canRecord } = useFrame();
  const settings = assistantConfigOf(config);
  const [reading, setReading] = useState(false);
  const [answer, setAnswer] = useState<MemoReadAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState<MemoChangeKind | null>(null);
  const [applied, setApplied] = useState<MemoChangeKind[]>([]);
  const [applyError, setApplyError] = useState<string | null>(null);
  // #997 알아낸 것: 읽은 메모의 기록 번호(올릴 때 근거로 보낸다)와 줄마다의 상태.
  const [readRecordId, setReadRecordId] = useState<string | null>(null);
  const [factRows, setFactRows] = useState<FactRow[]>([]);

  if (!settings?.enabled || !target) return null;

  const read = async () => {
    if (!staffKey || !canRecord || reading) return;
    setReading(true);
    setError(null);
    setAnswer(null);
    setApplied([]);
    setApplyError(null);
    setFactRows([]);
    setReadRecordId(null);
    try {
      const recordId = await resolveRecordId(oppId, target);
      if (!recordId) {
        setError(texts.notFound);
        return;
      }
      const envelope = await postMemoRead(oppId, target.recordKind, recordId, staffKey);
      setAnswer(envelope.data);
      setReadRecordId(recordId);
      setFactRows(
        envelope.data.proposals
          .filter((proposal) => proposal.kind === 'FACT')
          .map((proposal) => ({ ...NEW_ROW, text: proposal.text ?? '' })),
      );
    } catch (caught) {
      const detail = caught instanceof ApiError ? caught.body.message : errorTexts.network;
      setError(`${texts.failed} (${detail})`);
    } finally {
      setReading(false);
    }
  };

  /** 기존 저장 창구가 요구하는 지금 단계(거절이면 거절 이유 코드도)를 그대로 싣는다. */
  const keepStage = (): OutcomeRequest => ({
    status: outcome?.status ?? 'NOT_EXECUTED',
    ...(outcome?.status === 'LOST' && outcome.lostReasonCode
      ? { lostReasonCode: outcome.lostReasonCode }
      : {}),
  });

  const patchFact = (index: number, patch: Partial<FactRow>) =>
    setFactRows((rows) => rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));

  /** [올리기]: 그 줄의 글(고쳐 썼으면 고친 글)을 읽은 메모를 근거로 새 창구에 저장한다. 다른 줄은 그대로다. */
  const showFact = async (index: number) => {
    const row = factRows[index];
    const text = row?.text.trim() ?? '';
    if (!row || !staffKey || !canRecord || !readRecordId || row.saving || row.shown) return;
    if (text === '' || text.length > MEMO_FACT_MAX_LENGTH || findContact(text)) return;
    patchFact(index, { saving: true, error: null });
    try {
      const envelope = await postMemoFacts(
        oppId,
        [
          {
            text,
            sourceRecordKind: target.recordKind,
            sourceRecordId: readRecordId,
            decision: 'SHOWN',
          },
        ],
        staffKey,
      );
      patchFact(index, { saving: false, shown: true, editing: false, text });
      onFactsSaved?.(envelope.data.memoFacts);
    } catch (caught) {
      const detail =
        caught instanceof ApiError
          ? (caught.body.fields?.[0]?.message ?? caught.body.message)
          : errorTexts.network;
      patchFact(index, { saving: false, error: `${texts.factFailed} (${detail})` });
    }
  };

  const apply = async (proposal: ChangeProposal) => {
    if (!staffKey || !canRecord || applying) return;
    setApplying(proposal.kind);
    setApplyError(null);
    try {
      let saved: OutcomeRecord | null = null;
      if (proposal.kind === 'INDUSTRY') {
        await postIndustries(oppId, proposal.values, staffKey);
      } else {
        const body: OutcomeRequest =
          proposal.kind === 'PROCESS'
            ? {
                ...keepStage(),
                answers: proposal.values.map((answerId) => ({
                  questionId: processQuestionId ?? '',
                  answerId,
                })),
              }
            : {
                ...keepStage(),
                nextScheduleAt: proposal.date ?? '',
                nextScheduleNote: proposal.after[0] ?? '',
              };
        const envelope = await postOutcome(oppId, body, staffKey);
        saved = {
          version: envelope.data.version,
          updatedBy: envelope.data.updatedBy,
          updatedAt: envelope.data.updatedAt,
          status: envelope.data.status ?? body.status,
          lostReasonCode: body.lostReasonCode ?? null,
          nextScheduleAt:
            envelope.data.nextScheduleAt ?? body.nextScheduleAt ?? outcome?.nextScheduleAt ?? null,
          nextScheduleNote:
            envelope.data.nextScheduleNote ??
            body.nextScheduleNote ??
            outcome?.nextScheduleNote ??
            null,
        };
      }
      setApplied((done) => [...done, proposal.kind]);
      onApplied(proposal.kind, saved);
    } catch (caught) {
      const detail = caught instanceof ApiError ? caught.body.message : errorTexts.network;
      setApplyError(`${texts.applyFailed} (${detail})`);
    } finally {
      setApplying(null);
    }
  };

  return (
    <div data-testid="memo-read" style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Button
          data-testid="memo-read-button"
          onClick={() => void read()}
          loading={reading}
          disabled={!canRecord}
        >
          {texts.button} <PaidTag />
        </Button>
        <span data-testid="memo-read-hint" style={secondary}>
          {reading ? texts.reading : texts.buttonHint}
        </span>
      </div>
      {error ? (
        <p data-testid="memo-read-error" role="alert" style={{ margin: 0, color: colors.error }}>
          {error}
        </p>
      ) : null}
      {answer ? (
        <div
          data-testid="memo-read-answer"
          aria-live="polite"
          style={{
            display: 'grid',
            gap: 8,
            padding: 12,
            border: `1px solid ${colors.borderSecondary}`,
            borderRadius: radius.md,
            background: colors.bgLayout,
          }}
        >
          <span
            data-testid="memo-read-title"
            style={{
              justifySelf: 'start',
              padding: '2px 8px',
              borderRadius: radius.sm,
              background: statusPalette.wait.bg,
              color: statusPalette.wait.fg,
              fontSize: typography.fontSizeSecondary,
            }}
          >
            {texts.title}
          </span>
          {answer.summary ? (
            <p data-testid="memo-read-summary" style={{ margin: 0 }}>
              {answer.summary}
            </p>
          ) : null}
          {answer.proposals.length === 0 ? (
            <span data-testid="memo-read-empty" style={secondary}>
              {texts.noProposals}
            </span>
          ) : (
            // 값을 바꾸자는 제안만 여기에 그린다(FACT는 아래 "알아낸 것" 묶음). [반영]은 이 줄들에만 있다.
            answer.proposals.filter(isChange).map((proposal) => {
              const done = applied.includes(proposal.kind);
              const blocked = proposal.kind === 'PROCESS' && !processQuestionId;
              return (
                <div
                  key={proposal.kind}
                  data-testid={`memo-read-proposal-${proposal.kind}`}
                  style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}
                >
                  <span>{lineText(proposal)}</span>
                  <span style={secondary}>{texts.quote(proposal.quote)}</span>
                  {done ? (
                    <span data-testid={`memo-read-applied-${proposal.kind}`}>{texts.applied}</span>
                  ) : blocked ? (
                    <span style={secondary}>{texts.cannotApply}</span>
                  ) : (
                    <Button
                      size="small"
                      data-testid={`memo-read-apply-${proposal.kind}`}
                      onClick={() => void apply(proposal)}
                      loading={applying === proposal.kind}
                      disabled={!canRecord || applying !== null}
                    >
                      {texts.apply}
                    </Button>
                  )}
                </div>
              );
            })
          )}
          {applyError ? (
            <span data-testid="memo-read-apply-error" role="alert" style={{ color: colors.error }}>
              {applyError}
            </span>
          ) : null}
          {factRows.some((row) => !row.dismissed) ? (
            <div
              role="group"
              aria-label={texts.factsTitle}
              data-testid="memo-read-facts"
              style={{
                display: 'grid',
                gap: 6,
                padding: '8px 10px',
                border: `1px solid ${staffFact.bandBorder}`,
                borderRadius: radius.md,
                background: staffFact.bandBg,
              }}
            >
              <span>
                <strong data-testid="memo-read-facts-title">{texts.factsTitle}</strong>{' '}
                <span style={secondary}>{texts.factsHint}</span>
              </span>
              {answer.proposals
                .filter((proposal) => proposal.kind === 'FACT')
                .map((proposal, index) => {
                  const row = factRows[index];
                  if (!row || row.dismissed) return null;
                  const text = row.text.trim();
                  const contact = text !== '' && findContact(text) !== null;
                  const marked = SCRUB_MARKS.some((mark) => text.includes(mark));
                  const blocked = text === '' || contact;
                  return (
                    <div
                      key={index}
                      data-testid="memo-read-fact"
                      data-index={index}
                      style={{
                        display: 'grid',
                        gap: 4,
                        paddingTop: 6,
                        borderTop: `1px solid ${staffFact.rowLine}`,
                      }}
                    >
                      <div
                        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}
                      >
                        <span data-testid="memo-read-fact-text" style={{ flex: 1, minWidth: 160 }}>
                          <strong>{row.text}</strong>{' '}
                          <span style={secondary}>{texts.quote(proposal.quote)}</span>
                        </span>
                        {row.shown ? (
                          <span role="status" data-testid="memo-read-fact-shown">
                            {texts.factShown}
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', gap: 6, flex: 'none' }}>
                            <Button
                              size="small"
                              type="link"
                              style={{ padding: 0 }}
                              aria-expanded={row.editing}
                              aria-label={texts.factEditLabel(row.text)}
                              disabled={!canRecord || row.saving}
                              onClick={() => patchFact(index, { editing: !row.editing })}
                              data-testid="memo-read-fact-edit"
                            >
                              {row.editing ? texts.factEditDone : texts.factEdit}
                            </Button>
                            <Button
                              size="small"
                              type="primary"
                              aria-label={texts.factShowLabel(row.text)}
                              disabled={!canRecord || blocked || row.saving}
                              loading={row.saving}
                              onClick={() => void showFact(index)}
                              data-testid="memo-read-fact-show"
                            >
                              {texts.factShow}
                            </Button>
                            <Button
                              size="small"
                              aria-label={texts.factHideLabel(row.text)}
                              disabled={row.saving}
                              onClick={() => patchFact(index, { dismissed: true })}
                              data-testid="memo-read-fact-hide"
                            >
                              {texts.factHide}
                            </Button>
                          </span>
                        )}
                      </div>
                      {row.editing && !row.shown ? (
                        <>
                          <Input.TextArea
                            aria-label={texts.factInputLabel}
                            aria-invalid={contact ? 'true' : undefined}
                            value={row.text}
                            autoSize={{ minRows: 1, maxRows: 3 }}
                            maxLength={MEMO_FACT_MAX_LENGTH}
                            onChange={(event) =>
                              patchFact(index, { text: event.target.value, error: null })
                            }
                            disabled={!canRecord || row.saving}
                            data-testid="memo-read-fact-input"
                          />
                          <span style={secondary} data-testid="memo-read-fact-counter">
                            {recordsArea.noteCounter(row.text.length, MEMO_FACT_MAX_LENGTH)}
                          </span>
                        </>
                      ) : null}
                      {!row.shown && text === '' ? (
                        <span style={secondary} data-testid="memo-read-fact-empty">
                          {texts.factEmpty}
                        </span>
                      ) : null}
                      {!row.shown && contact ? (
                        <span
                          role="alert"
                          data-testid="memo-read-fact-contact"
                          style={{ color: warn.text, fontSize: typography.fontSizeSecondary }}
                        >
                          {texts.factContact}
                        </span>
                      ) : null}
                      {!row.shown && marked ? (
                        <span style={secondary} data-testid="memo-read-fact-marked">
                          {texts.factPlaceholder}
                        </span>
                      ) : null}
                      {row.error ? (
                        <span
                          role="alert"
                          data-testid="memo-read-fact-error"
                          style={{ color: colors.error }}
                        >
                          {row.error}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
            </div>
          ) : null}
          {answer.removedNames + answer.removedContacts > 0 ? (
            <span data-testid="memo-read-removed" style={secondary}>
              {texts.removed(answer.removedNames, answer.removedContacts)}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
