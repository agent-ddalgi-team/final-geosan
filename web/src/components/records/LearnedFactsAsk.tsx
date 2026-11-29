// 접촉을 저장한 뒤 "이번에 알아낸 것"(#997, PM 결정 2026-11-29 시안 "가").
// 기록 남기기 칸에서 접촉 저장([이대로 저장] · [접촉 기록 저장])이 끝나면, 이번 접촉에서 새로 알아낸 답마다
// 기업 정보(한눈에 · 왜 이 회사인가)에 올릴지 묻는다. 자동으로 올리지 않는다(들은 말은 틀리거나 바뀔 수 있다).
//   줄마다 "지금 도금 방식 외주 줌 [올리기][안 올림]" + 아래 [모두 올리기][나중에]
//   [올리기] · [안 올림]은 그 줄만, [모두 올리기]는 남은 줄 전부를 한 요청으로 보낸다. 정한 줄은 상자에서 빠진다.
//   [나중에]는 저장 없이 닫는다(기업 상세 한눈에의 주황 줄 "아직 정하지 않은 것"에 남는다).
// 어떤 줄이 "이번에 알아낸 것"인지는 부모(RecordsArea)가 정해 넘긴다. 이 부품은 받은 줄을 그리고 결정을 저장한다.
import { Button } from 'antd';
import type { LearnedFactView } from '../../api/types';
import { learnedFactTexts as texts } from '../../labels/ko';
import { colors, radius, staffFact, typography } from '../../theme/tokens';
import { FactErrorLine, PickStaffHint } from '../detail/FactNotice';
import { decisionOf, factKeyOf, factName, heardLine, useFactSave } from '../detail/factRows';

export interface LearnedFactsAskProps {
  oppId: string;
  /** 이번 접촉에서 새로 알아낸 것 가운데 아직 정하지 않은 줄. 비면 아무것도 그리지 않는다. */
  facts: readonly LearnedFactView[];
  /** 저장 응답의 목록 전체(상세가 화면 값을 바꾼다). */
  onSaved: (list: LearnedFactView[]) => void;
  /** [나중에]: 저장 없이 닫는다. */
  onLater: () => void;
  /** 그 사이 답이 바뀌었을 때(409) [다시 읽기]. */
  onReload?: () => void;
}

export default function LearnedFactsAsk({
  oppId,
  facts,
  onSaved,
  onLater,
  onReload,
}: LearnedFactsAskProps) {
  const { busy, error, canSave, saveLearned, reloadWith } = useFactSave(oppId, {
    onLearnedSaved: onSaved,
  });
  if (facts.length === 0) return null;
  const disabled = !canSave || busy !== null;
  const titleId = `learned-ask-title-${oppId}`;

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-testid="learned-ask"
      data-count={facts.length}
      style={{
        display: 'grid',
        gap: 8,
        padding: 12,
        border: `1px solid ${staffFact.bandBorder}`,
        borderRadius: radius.control,
        background: staffFact.bandBg,
      }}
    >
      <div id={titleId}>
        <strong data-testid="learned-ask-title">{texts.askTitle(facts.length)}</strong>{' '}
        <span style={{ color: colors.textSecondary, fontSize: typography.fontSizeSecondary }}>
          {texts.askLead}
        </span>
      </div>
      <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid' }}>
        {facts.map((fact) => {
          const key = factKeyOf(fact);
          const line = heardLine(fact);
          return (
            <li
              key={key}
              data-testid="learned-ask-row"
              data-question={fact.questionId}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 10,
                padding: '8px 0',
                borderTop: `1px solid ${staffFact.rowLine}`,
              }}
            >
              <span style={{ flex: 1, minWidth: 140 }}>
                <span
                  style={{ color: colors.textSecondary, fontSize: typography.fontSizeSecondary }}
                >
                  {factName(fact)}
                </span>{' '}
                <strong>{fact.heardAnswer}</strong>
              </span>
              <span style={{ display: 'inline-flex', gap: 6, flex: 'none' }}>
                <Button
                  size="small"
                  type="primary"
                  disabled={disabled}
                  loading={busy === `show:${key}`}
                  aria-label={texts.actionLabel(line, texts.show)}
                  onClick={() => void saveLearned(`show:${key}`, [decisionOf(fact, 'SHOWN')])}
                  data-testid="learned-ask-show"
                >
                  {texts.show}
                </Button>
                <Button
                  size="small"
                  disabled={disabled}
                  loading={busy === `hide:${key}`}
                  aria-label={texts.actionLabel(line, texts.hide)}
                  onClick={() => void saveLearned(`hide:${key}`, [decisionOf(fact, 'HIDDEN')])}
                  data-testid="learned-ask-hide"
                >
                  {texts.hide}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
        <Button
          size="small"
          type="primary"
          disabled={disabled}
          loading={busy === 'show-all'}
          onClick={() =>
            void saveLearned(
              'show-all',
              facts.map((fact) => decisionOf(fact, 'SHOWN')),
            )
          }
          data-testid="learned-ask-show-all"
        >
          {texts.showAll}
        </Button>
        <Button
          size="small"
          disabled={busy !== null}
          onClick={onLater}
          data-testid="learned-ask-later"
        >
          {texts.later}
        </Button>
      </div>
      <FactErrorLine error={error} onReload={reloadWith(onReload)} testId="learned-ask-error" />
      <PickStaffHint show={!canSave} testId="learned-ask-pick-staff" />
      <span
        data-testid="learned-ask-hint"
        style={{ color: colors.textDimmed, fontSize: typography.fontSizeSecondary - 1 }}
      >
        {texts.askHint}
      </span>
    </div>
  );
}
