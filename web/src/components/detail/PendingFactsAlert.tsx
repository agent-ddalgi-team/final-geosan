// 기업 상세 › 한눈에 위 주황 알림(#997, PM 결정 2026-11-29 시안 "나"):
// 통화로 알아낸 것 가운데 아직 올릴지 정하지 않은 것이 있으면 그 자리에서 정하게 한다.
//   1가지  "통화로 알아낸 것 가운데 아직 정하지 않은 것 1가지가 있습니다 · 자료·견적 요청: 견적 요청 (11/25 메일)" [올리기][안 올림]
//   여러 가지  첫 줄 내용 + "외 n가지" + [모두 보기] → 줄 목록이 펴지고 줄마다 [올리기][안 올림]
// 접촉 저장 뒤 [나중에]를 눌렀거나 다른 화면에서 저장한 답이 여기에 남는다. 정한 줄은 목록에서 빠지고 다 정하면 알림이 사라진다.
// 같은 질문에 다른 답을 새로 들으면 서버가 그 줄을 결정 전으로 돌려보내므로 이 알림에 다시 나온다
// (예전 답이 무엇이었는지는 서버가 주지 않아 "바뀌었습니다" 문구는 따로 그리지 않는다).
import { useState } from 'react';
import { Button } from 'antd';
import type { LearnedFactView } from '../../api/types';
import { learnedFactTexts as texts } from '../../labels/ko';
import { radius, typography, warn } from '../../theme/tokens';
import { FactErrorLine, PickStaffHint } from './FactNotice';
import {
  decisionOf,
  factKeyOf,
  factName,
  heardLine,
  heardOnOf,
  splitFacts,
  useFactSave,
} from './factRows';

export interface PendingFactsAlertProps {
  oppId: string;
  /** 상세 records.learnedFacts 전체. 결정 전인 줄만 골라 보인다. */
  facts: readonly LearnedFactView[];
  /** 저장 응답의 목록 전체. */
  onSaved: (list: LearnedFactView[]) => void;
  /** 그 사이 답이 바뀌었을 때(409) [다시 읽기]. */
  onReload?: () => void;
}

/** "자료·견적 요청: 견적 요청 (11/25 메일)" */
function pendingText(fact: LearnedFactView): string {
  return texts.pendingLine(factName(fact), fact.heardAnswer, heardOnOf(fact));
}

export default function PendingFactsAlert({
  oppId,
  facts,
  onSaved,
  onReload,
}: PendingFactsAlertProps) {
  const [open, setOpen] = useState(false);
  const { busy, error, canSave, saveLearned, reloadWith } = useFactSave(oppId, {
    onLearnedSaved: onSaved,
  });
  const { pending } = splitFacts(facts);
  if (pending.length === 0) return null;
  const first = pending[0];
  const many = pending.length > 1;
  const listId = `pending-facts-list-${oppId}`;

  const buttons = (fact: LearnedFactView) => {
    const key = factKeyOf(fact);
    const line = heardLine(fact);
    return (
      <span style={{ display: 'inline-flex', gap: 6, flex: 'none' }}>
        <Button
          size="small"
          type="primary"
          disabled={!canSave || busy !== null}
          loading={busy === `show:${key}`}
          aria-label={texts.actionLabel(line, texts.show)}
          onClick={() => void saveLearned(`show:${key}`, [decisionOf(fact, 'SHOWN')])}
          data-testid="pending-fact-show"
          data-question={fact.questionId}
        >
          {texts.show}
        </Button>
        <Button
          size="small"
          disabled={!canSave || busy !== null}
          loading={busy === `hide:${key}`}
          aria-label={texts.actionLabel(line, texts.hide)}
          onClick={() => void saveLearned(`hide:${key}`, [decisionOf(fact, 'HIDDEN')])}
          data-testid="pending-fact-hide"
          data-question={fact.questionId}
        >
          {texts.hide}
        </Button>
      </span>
    );
  };

  return (
    <div
      role="group"
      aria-label={texts.pendingListLabel}
      data-testid="pending-facts"
      data-count={pending.length}
      style={{
        display: 'grid',
        gap: 8,
        marginBottom: 12,
        padding: '8px 12px',
        borderRadius: radius.control,
        background: warn.bg,
        border: `1px solid ${warn.border}`,
        color: warn.text,
        fontSize: typography.fontSizeSecondary,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <span data-testid="pending-facts-text" style={{ flex: 1, minWidth: 200 }}>
          {texts.pendingLead} <strong>{texts.pendingCount(pending.length)}</strong>
          {texts.pendingTail} · {pendingText(first)}
          {many ? ` ${texts.pendingMore(pending.length - 1)}` : ''}
        </span>
        {many ? (
          <Button
            size="small"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((value) => !value)}
            data-testid="pending-facts-toggle"
          >
            {open ? texts.pendingClose : texts.pendingOpen}
          </Button>
        ) : (
          buttons(first)
        )}
      </div>
      {many && open ? (
        <ul
          id={listId}
          aria-label={texts.pendingListLabel}
          data-testid="pending-facts-list"
          style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid' }}
        >
          {pending.map((fact) => (
            <li
              key={factKeyOf(fact)}
              data-testid="pending-fact"
              data-question={fact.questionId}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 10,
                padding: '6px 0',
                borderTop: `1px solid ${warn.border}`,
              }}
            >
              <span style={{ flex: 1, minWidth: 200 }}>{pendingText(fact)}</span>
              {buttons(fact)}
            </li>
          ))}
        </ul>
      ) : null}
      <FactErrorLine error={error} onReload={reloadWith(onReload)} testId="pending-facts-error" />
      <PickStaffHint show={!canSave} testId="pending-facts-pick-staff" />
    </div>
  );
}
