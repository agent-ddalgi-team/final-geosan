// 기업 상세 › 왜 이 회사인가 › "담당자가 확인한 것" 묶음(#997, PM 결정 2026-11-29 시안 "다" · "마" · "바").
// 공식 자료 근거 줄들 아래에 따로 둔다. 연보라 띠 제목 + 줄마다 꼬리표 글("담당자 확인" · "담당자가 고침")로
// 공식 근거(등급이 붙는 줄)와 가른다(색만으로 가르지 않는다).
//   올린 답   이름 · 값 · "11/7 통화 · 영업 담당" · [기록 보기 →] · 꼬리표 · [고치기] · [내리기]
//             고친 줄은 값이 고친 보기이고 "담당자가 고침 · 11/29 · 영업 담당", 아래 작은 글에 통화에서 들은 답과 [기록 보기 →]
//   올린 메모 글   글 · "11/12 메모 · 영업 담당" · [메모 보기 →] · 꼬리표 · [고치기] · [내리기]
//   [고치기]  답은 그 질문의 보기를 다시 고르고(꼬리 질문 묶음에서), 메모 글은 글을 고쳐 쓴다. 기업 정보에 보이는 내용만 바뀐다.
//   [내리기]  되묻지 않는다(다시 올릴 수 있다). 답은 맨 아래 "올리지 않은 것 n가지"에서 [올리기]로 되돌리고,
//             메모 글은 서버 목록에서 사라지므로 내린 직후 그 자리의 "내렸습니다 [되돌리기]"로 되돌린다(이 화면이 열려 있는 동안만).
// 줄이 하나도 없고 결정 전인 것도 없으면 묶음을 그리지 않는다. 결정 전인 것은 위 "한눈에"의 주황 줄 한 곳에서 정한다.
// "공식 자료와 서로 다름" 표시는 서버가 견줄 값을 주지 않아 그리지 않는다(지어내지 않는다).
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Button, Input } from 'antd';
import { MEMO_FACT_MAX_LENGTH } from '../../api/learnedFacts';
import type { LearnedFactView, MemoFactView, SalesQuestions } from '../../api/types';
import { learnedFactTexts as texts, recordsArea } from '../../labels/ko';
import { accent, colors, detailLayout, radius, staffFact, warn } from '../../theme/tokens';
import { formatMonthDay } from '../../utils/time';
import { useFrame } from '../frame/FrameContext';
import ChoiceChips from '../records/ChoiceChips';
import { findContact } from '../records/contactGuard';
import { FactErrorLine, PickStaffHint } from './FactNotice';
import {
  correctionOf,
  decisionOf,
  factKeyOf,
  factLine,
  factName,
  heardLine,
  heardOnOf,
  memoItemOf,
  memoOnOf,
  memoSourceOf,
  recordLineId,
  recordOf,
  splitFacts,
  useFactSave,
} from './factRows';
import type { RecordTarget } from './factRows';

export interface StaffFactsProps {
  oppId: string;
  learnedFacts: readonly LearnedFactView[];
  memoFacts: readonly MemoFactView[];
  /** 꼬리 질문 묶음. [고치기]의 보기 목록에 쓴다. 아직 못 받았거나 못 읽었으면 null → 답 [고치기]를 누를 수 없다. */
  questions: SalesQuestions | null;
  /** 꼬리 질문 묶음을 읽다가 실패했는가. 실패했으면 [고치기]를 누를 수 없는 이유를 알린다. */
  questionsFailed?: boolean;
  onLearnedSaved: (list: LearnedFactView[]) => void;
  onMemoSaved: (list: MemoFactView[]) => void;
  /** 그 사이 답이 바뀌었을 때(409) [다시 읽기]. */
  onReload?: () => void;
  /** [기록 보기 →] · [메모 보기 →]: 오른쪽 "기록" 칸의 그 줄로 간다. */
  onGoRecord: (target: RecordTarget) => void;
  /** 제목 띠를 카드 좌우 끝까지 닿게 할 때의 카드 안쪽 여백(px). */
  bleed?: number;
  memoMax?: number;
}

const small = { color: colors.textSecondary, fontSize: detailLayout.smallFont } as const;
const linkStyle: CSSProperties = {
  color: accent.text,
  fontSize: detailLayout.smallFont,
  textDecoration: 'underline',
  whiteSpace: 'nowrap',
};
const actionStyle: CSSProperties = { padding: 0, height: 'auto', fontSize: detailLayout.smallFont };
// 줄 하나: 이름 | 본문 | 꼬리표 · 단추. 칸이 좁으면(영업 코치 칸이 옆에 있을 때) 꼬리표 · 단추가 아랫줄 오른쪽으로 내려간다.
const rowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '6px 10px',
  alignItems: 'flex-start',
  padding: '9px 0',
  borderTop: `1px solid ${staffFact.rowLine}`,
};
const bodyStyle: CSSProperties = {
  flex: '1 1 170px',
  minWidth: 0,
  display: 'grid',
  gap: 2,
  wordBreak: 'keep-all',
  overflowWrap: 'anywhere',
};
const nameStyle: CSSProperties = {
  flex: 'none',
  width: staffFact.nameWidth,
  fontSize: detailLayout.smallFont,
  fontWeight: 600,
  color: staffFact.name,
  paddingTop: 3,
  wordBreak: 'keep-all',
};
const panelStyle: CSSProperties = {
  flex: '1 1 100%',
  display: 'grid',
  gap: 8,
  padding: 12,
  border: `1px solid ${staffFact.bandBorder}`,
  borderRadius: radius.control,
  background: staffFact.bandBg,
};

/** 꼬리표 글: 공식 근거와 가르는 말. 색과 함께 늘 글로 보인다. */
function FactTag({ corrected }: { corrected: boolean }) {
  return (
    <span
      data-testid="staff-fact-tag"
      style={{
        fontSize: 12,
        fontWeight: 600,
        padding: '1px 7px',
        borderRadius: radius.tag,
        background: staffFact.label.bg,
        color: staffFact.label.fg,
        whiteSpace: 'nowrap',
      }}
    >
      {corrected ? texts.corrected : texts.confirmed}
    </span>
  );
}

function RecordLink({
  target,
  label,
  onGo,
}: {
  target: RecordTarget;
  label: string;
  onGo: (target: RecordTarget) => void;
}) {
  return (
    <a
      href={`#${recordLineId(target)}`}
      onClick={(event) => {
        event.preventDefault();
        onGo(target);
      }}
      data-testid="staff-fact-record-link"
      style={linkStyle}
    >
      {label} <span aria-hidden="true">→</span>
    </a>
  );
}

export default function StaffFacts({
  oppId,
  learnedFacts,
  memoFacts,
  questions,
  questionsFailed = false,
  onLearnedSaved,
  onMemoSaved,
  onReload,
  onGoRecord,
  bleed = 0,
  memoMax = MEMO_FACT_MAX_LENGTH,
}: StaffFactsProps) {
  const { config } = useFrame();
  const { busy, error, canSave, clearError, saveLearned, saveMemo, reloadWith } = useFactSave(
    oppId,
    {
      onLearnedSaved,
      onMemoSaved,
    },
  );
  // 고치는 중인 줄(한 번에 한 줄): 답은 "L:질문", 메모 글은 "M:묶음 번호".
  const [fixing, setFixing] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [hiddenOpen, setHiddenOpen] = useState(false);
  // 방금 내린 메모 글. 서버 목록에는 없어 이 화면이 들고 있는 동안만 [되돌리기]를 보인다.
  const [lowered, setLowered] = useState<MemoFactView[]>([]);

  const { shown, pending, hidden } = splitFacts(learnedFacts);
  const liveKeys = new Set(memoFacts.map((fact) => fact.factKey));
  const loweredNow = lowered.filter((fact) => !liveKeys.has(fact.factKey));
  if (shown.length + pending.length + hidden.length + memoFacts.length + loweredNow.length === 0) {
    return null;
  }

  const nameOf = (key: string | null | undefined): string | null =>
    key ? (config?.staff.find((entry) => entry.key === key)?.displayName ?? key) : null;
  const optionsOf = (fact: LearnedFactView) =>
    questions?.questions.find((question) => question.questionId === fact.questionId)?.answers ??
    null;
  // 질문 묶음을 못 읽었거나 그 질문이 묶음에 없으면 보기를 보일 수 없다 → [고치기]를 누를 수 없고 이유를 알린다.
  // 아직 받는 중이면(실패 아님) 단추만 잠깐 눌리지 않는다.
  const fixBlocked =
    (questionsFailed || questions !== null) && shown.some((fact) => optionsOf(fact) === null);
  const disabled = !canSave || busy !== null;

  function closeFix() {
    setFixing(null);
    setPicked(null);
    setDraft('');
  }

  function openLearnedFix(fact: LearnedFactView) {
    clearError();
    setFixing(`L:${fact.questionId}`);
    setPicked(fact.answerId);
  }

  function openMemoFix(fact: MemoFactView) {
    clearError();
    setFixing(`M:${fact.factKey}`);
    setDraft(fact.text);
  }

  async function saveLearnedFix(fact: LearnedFactView) {
    if (!picked || picked === fact.answerId) return;
    const ok = await saveLearned(`fix:${factKeyOf(fact)}`, [correctionOf(fact, picked)]);
    if (ok) closeFix();
  }

  async function saveMemoFix(fact: MemoFactView) {
    const text = draft.trim();
    if (text === '' || text === fact.text || text.length > memoMax || findContact(text)) return;
    const ok = await saveMemo(`fix:${fact.factKey}`, [memoItemOf(fact, 'SHOWN', text)]);
    if (ok) closeFix();
  }

  async function lowerMemo(fact: MemoFactView) {
    const ok = await saveMemo(`lower:${fact.factKey}`, [memoItemOf(fact, 'HIDDEN')]);
    if (ok) {
      setLowered((list) => [...list.filter((item) => item.factKey !== fact.factKey), fact]);
      if (fixing === `M:${fact.factKey}`) closeFix();
    }
  }

  async function restoreMemo(fact: MemoFactView) {
    const ok = await saveMemo(`restore:${fact.factKey}`, [memoItemOf(fact, 'SHOWN')]);
    if (ok) setLowered((list) => list.filter((item) => item.factKey !== fact.factKey));
  }

  /** 줄 오른쪽: 꼬리표 + [고치기] · [내리기]. 고치는 중이면 "고치는 중". */
  function actions(
    key: string,
    line: string,
    corrected: boolean,
    onFix: () => void,
    onLower: () => void,
    fixDisabled: boolean,
    lowerBusyKey: string,
  ): ReactNode {
    if (fixing === key) {
      return (
        <span
          data-testid="staff-fact-fixing"
          style={{ ...small, flex: 'none', marginLeft: 'auto' }}
        >
          {texts.fixing}
        </span>
      );
    }
    return (
      <span
        style={{
          display: 'inline-flex',
          flex: 'none',
          gap: 8,
          alignItems: 'center',
          marginLeft: 'auto',
        }}
      >
        <FactTag corrected={corrected} />
        <Button
          type="link"
          size="small"
          style={actionStyle}
          disabled={disabled || fixDisabled}
          aria-label={texts.actionLabel(line, texts.fix)}
          onClick={onFix}
          data-testid="staff-fact-fix"
        >
          {texts.fix}
        </Button>
        <Button
          type="link"
          size="small"
          style={actionStyle}
          disabled={disabled}
          loading={busy === lowerBusyKey}
          aria-label={texts.actionLabel(line, texts.lower)}
          onClick={onLower}
          data-testid="staff-fact-lower"
        >
          {texts.lower}
        </Button>
      </span>
    );
  }

  const fixButtons = (onSave: () => void, saveDisabled: boolean, savingKey: string) => (
    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
      <Button
        type="primary"
        size="small"
        disabled={disabled || saveDisabled}
        loading={busy === savingKey}
        onClick={onSave}
        data-testid="staff-fact-fix-save"
      >
        {texts.fixSave}
      </Button>
      <Button
        size="small"
        disabled={busy !== null}
        onClick={closeFix}
        data-testid="staff-fact-fix-cancel"
      >
        {texts.cancel}
      </Button>
    </div>
  );

  const draftText = draft.trim();
  const draftContact = draftText !== '' && findContact(draftText) !== null;

  return (
    <div data-testid="staff-facts" style={{ display: 'grid' }}>
      <h3
        id={`staff-facts-title-${oppId}`}
        data-testid="staff-facts-title"
        style={{
          margin: `4px ${-bleed}px 0`,
          padding: `8px ${bleed}px`,
          background: staffFact.bandBg,
          borderTop: `1px solid ${staffFact.bandBorder}`,
          borderBottom: `1px solid ${staffFact.bandBorder}`,
          fontSize: 13.5,
          fontWeight: 600,
          color: staffFact.name,
        }}
      >
        {texts.groupTitle}{' '}
        <span style={{ fontWeight: 400, color: colors.textSecondary }}>{texts.groupHint}</span>
      </h3>
      {shown.length + memoFacts.length + loweredNow.length > 0 ? (
        <ul
          aria-labelledby={`staff-facts-title-${oppId}`}
          data-testid="staff-facts-list"
          style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid' }}
        >
          {shown.map((fact, index) => {
            const key = `L:${fact.questionId}`;
            const options = optionsOf(fact);
            const staff = fact.staffName ?? nameOf(fact.staffKey);
            const heardOn = heardOnOf(fact);
            return (
              <li
                key={key}
                data-testid="staff-fact"
                data-kind="LEARNED"
                data-question={fact.questionId}
                data-corrected={fact.corrected ? 'true' : undefined}
                style={{ ...rowStyle, borderTop: index === 0 ? 0 : rowStyle.borderTop }}
              >
                <strong data-testid="staff-fact-name" style={nameStyle}>
                  {factName(fact)}
                </strong>
                <div style={bodyStyle}>
                  <div>
                    <strong data-testid="staff-fact-value">{fact.answer}</strong>{' '}
                    {fact.corrected ? (
                      <span data-testid="staff-fact-source" style={small}>
                        {texts.correctedBy(formatMonthDay(fact.decidedAt), nameOf(fact.decidedBy))}
                      </span>
                    ) : (
                      <>
                        <span data-testid="staff-fact-source" style={small}>
                          {texts.source([heardOn, staff])}
                        </span>{' '}
                        <RecordLink
                          target={recordOf(fact)}
                          label={texts.recordView}
                          onGo={onGoRecord}
                        />
                      </>
                    )}
                  </div>
                  {fact.corrected ? (
                    <div data-testid="staff-fact-heard" style={small}>
                      {texts.heardWas(fact.heardAnswer, heardOn)}{' '}
                      <RecordLink
                        target={recordOf(fact)}
                        label={texts.recordView}
                        onGo={onGoRecord}
                      />
                    </div>
                  ) : null}
                </div>
                {actions(
                  key,
                  factLine(fact),
                  fact.corrected === true,
                  () => openLearnedFix(fact),
                  () => void saveLearned(`lower:${factKeyOf(fact)}`, [decisionOf(fact, 'HIDDEN')]),
                  options === null,
                  `lower:${factKeyOf(fact)}`,
                )}
                {fixing === key && options ? (
                  <div data-testid="staff-fact-fix-panel" style={panelStyle}>
                    <div id={`staff-fact-fix-ask-${fact.questionId}`}>
                      {texts.fixAsk} <span style={small}>{fact.question}</span>
                    </div>
                    <ChoiceChips
                      labelledBy={`staff-fact-fix-ask-${fact.questionId}`}
                      value={picked}
                      options={options.map((option) => ({
                        value: option.answerId,
                        label: option.label,
                      }))}
                      onChange={setPicked}
                      disabled={disabled}
                      testId="staff-fact-fix-options"
                    />
                    {fact.corrected && picked === fact.heardAnswerId ? (
                      <span data-testid="staff-fact-fix-back" style={small}>
                        {texts.fixBackToHeard}
                      </span>
                    ) : null}
                    {fixButtons(
                      () => void saveLearnedFix(fact),
                      picked === null || picked === fact.answerId,
                      `fix:${factKeyOf(fact)}`,
                    )}
                    <span style={small}>{texts.fixNote}</span>
                  </div>
                ) : null}
              </li>
            );
          })}
          {memoFacts.map((fact, index) => {
            const key = `M:${fact.factKey}`;
            const staff = fact.staffName ?? nameOf(fact.staffKey);
            return (
              <li
                key={key}
                data-testid="staff-fact"
                data-kind="MEMO"
                data-fact={fact.factKey}
                data-corrected={fact.edited ? 'true' : undefined}
                style={{
                  ...rowStyle,
                  borderTop: shown.length === 0 && index === 0 ? 0 : rowStyle.borderTop,
                }}
              >
                <strong data-testid="staff-fact-name" style={nameStyle}>
                  {texts.memoName}
                </strong>
                <div style={bodyStyle}>
                  <div>
                    <strong data-testid="staff-fact-value">{fact.text}</strong>{' '}
                    <span data-testid="staff-fact-source" style={small}>
                      {texts.source([memoOnOf(fact), staff])}
                    </span>{' '}
                    <RecordLink
                      target={memoSourceOf(fact)}
                      label={texts.memoView}
                      onGo={onGoRecord}
                    />
                  </div>
                </div>
                {actions(
                  key,
                  fact.text,
                  fact.edited === true,
                  () => openMemoFix(fact),
                  () => void lowerMemo(fact),
                  false,
                  `lower:${fact.factKey}`,
                )}
                {fixing === key ? (
                  <div data-testid="staff-fact-fix-panel" style={panelStyle}>
                    <Input.TextArea
                      aria-label={texts.memoFixLabel}
                      aria-invalid={draftContact ? 'true' : undefined}
                      value={draft}
                      autoSize={{ minRows: 2, maxRows: 4 }}
                      maxLength={memoMax}
                      onChange={(event) => setDraft(event.target.value)}
                      disabled={disabled}
                      data-testid="staff-fact-fix-input"
                    />
                    <span data-testid="staff-fact-fix-counter" style={small}>
                      {recordsArea.noteCounter(draft.length, memoMax)}
                    </span>
                    {draftContact ? (
                      <span
                        role="alert"
                        data-testid="staff-fact-fix-contact"
                        style={{ color: warn.text, fontSize: detailLayout.smallFont }}
                      >
                        {texts.memoFixContact}
                      </span>
                    ) : null}
                    {draftText === '' ? (
                      <span data-testid="staff-fact-fix-empty" style={small}>
                        {texts.memoFixEmpty}
                      </span>
                    ) : null}
                    {fixButtons(
                      () => void saveMemoFix(fact),
                      draftText === '' || draftText === fact.text || draftContact,
                      `fix:${fact.factKey}`,
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
          {loweredNow.map((fact) => (
            <li
              key={`lowered:${fact.factKey}`}
              data-testid="staff-fact-lowered"
              data-fact={fact.factKey}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                alignItems: 'center',
                padding: '9px 0',
                borderTop: `1px solid ${staffFact.rowLine}`,
                ...small,
              }}
            >
              <span role="status">
                {texts.lowered} · {fact.text}
              </span>
              <Button
                size="small"
                disabled={disabled}
                loading={busy === `restore:${fact.factKey}`}
                aria-label={texts.actionLabel(fact.text, texts.restore)}
                onClick={() => void restoreMemo(fact)}
                data-testid="staff-fact-restore"
              >
                {texts.restore}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {pending.length > 0 ? (
        <span data-testid="staff-facts-pending" style={{ ...small, paddingTop: 8 }}>
          {texts.pendingInGroup(pending.length)}
        </span>
      ) : null}
      {hidden.length > 0 ? (
        <div data-testid="staff-facts-hidden" style={{ display: 'grid', gap: 2, paddingTop: 6 }}>
          <div>
            <Button
              type="link"
              size="small"
              style={actionStyle}
              aria-expanded={hiddenOpen}
              aria-controls={`staff-facts-hidden-${oppId}`}
              onClick={() => setHiddenOpen((open) => !open)}
              data-testid="staff-facts-hidden-toggle"
            >
              {texts.hiddenToggle(hidden.length)}{' '}
              <span aria-hidden="true">{hiddenOpen ? '▾' : '▸'}</span>
            </Button>
          </div>
          {hiddenOpen ? (
            <ul
              id={`staff-facts-hidden-${oppId}`}
              aria-label={texts.hiddenListLabel}
              style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid' }}
            >
              {hidden.map((fact) => (
                <li
                  key={factKeyOf(fact)}
                  data-testid="staff-fact-hidden"
                  data-question={fact.questionId}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 8,
                    alignItems: 'center',
                    padding: '6px 0',
                    ...small,
                  }}
                >
                  <span>
                    {heardLine(fact)} ({heardOnOf(fact)})
                  </span>
                  <Button
                    size="small"
                    disabled={disabled}
                    loading={busy === `show:${factKeyOf(fact)}`}
                    aria-label={texts.actionLabel(heardLine(fact), texts.show)}
                    onClick={() =>
                      void saveLearned(`show:${factKeyOf(fact)}`, [decisionOf(fact, 'SHOWN')])
                    }
                    data-testid="staff-fact-show"
                  >
                    {texts.show}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {fixBlocked ? (
        <span data-testid="staff-facts-fix-blocked" style={{ ...small, paddingTop: 6 }}>
          {texts.fixNoQuestions}
        </span>
      ) : null}
      <FactErrorLine error={error} onReload={reloadWith(onReload)} testId="staff-facts-error" />
      <PickStaffHint show={!canSave} testId="staff-facts-pick-staff" />
    </div>
  );
}
