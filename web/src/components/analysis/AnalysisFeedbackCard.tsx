// #824(#802 2단계-가) 영업 분석 맨 위 "AI 분석 피드백" 카드.
// 숫자 표와 회사별 기록(메모·사유·답, 연락처 지운 사본, #802 11/20)을 외부 AI에 보내 실패를 먼저(어디서 → 왜 → 실패 전 신호 → 성공과 다른 점 → 다음엔), 성공,
// 다음 할 일을 근거 숫자와 함께 받는다. 기간마다 저장본을 먼저 읽고(AI 호출 없음), [AI 분석 받기 💰]를
// 눌러야 부른다. 영업 기록 스위치가 꺼져 있거나 담당자를 안 골랐거나 보기 전용이면 단추가 잠긴다.
// #887: 지난 분석의 제안을 돌아본 "🔁 지난 제안 돌아보기"를 맨 위에, 다음 할 일의 일정 제안은 영업 코치와
// 같은 [넣기] 줄로 보인다(누를 때만 저장, 기록 끝말 "· 영업 분석 제안").
// #1057(PM 결정 2026-12-02): 글이 길어도 그림 옆이 비지 않게 카드를 둘로 나눠 그린다. 위 카드는 제목 · 요청 단추 ·
// 후속 영업 제안(가로 카드), 아래 카드는 거절 · 성과 요인을 전체 폭 두 칸으로 흘린다. 내용은 그대로다.
import { useEffect, useState, type CSSProperties } from 'react';
import { Button } from 'antd';
import { ApiError } from '../../api/client';
import {
  getSalesFeedback,
  requestSalesFeedback,
  type AnalysisFeedback,
  type AnalysisPeriod,
  type FeedbackClaim,
  type FeedbackState,
} from '../../api/salesAnalysis';
import type { AssistantSuggestion } from '../../api/assistant';
import { analysisFeedbackTexts as t } from '../../labels/ko';
import { SuggestionItem } from '../assistant/AssistantAnswerBox';
import PaidTag from '../common/PaidTag';
import { colors, radius, typography } from '../../theme/tokens';
import { useFrame } from '../frame/FrameContext';

const secondary = { color: colors.textSecondary, fontSize: typography.fontSizeSecondary } as const;
const box = {
  display: 'grid',
  gap: 12,
  background: colors.bgContainer,
  border: `1px solid ${colors.borderSecondary}`,
  borderRadius: radius.card,
  padding: '18px 20px',
  alignContent: 'start',
  minWidth: 0,
} as const;

function Claims({ items, testId }: { items: FeedbackClaim[]; testId: string }) {
  if (items.length === 0) return null;
  return (
    <ul data-testid={testId} style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
      {items.map((item, index) => (
        <li key={`${testId}-${index}`}>
          <span>{item.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** 묶음 하나(제목 + 주장 목록). 두 칸으로 흐를 때 묶음이 칸 사이에서 잘리지 않게 한다. */
function Part({
  title,
  parts,
  labels,
  testId,
}: {
  title: string;
  parts: Record<string, FeedbackClaim[]>;
  labels: Record<string, string>;
  testId: string;
}) {
  const filled = Object.entries(parts).filter(([, items]) => items.length > 0);
  if (filled.length === 0) return null;
  return (
    <section data-testid={testId} className="analysis-feedback-part">
      <h3 style={{ margin: '0 0 8px', fontSize: typography.fontSize, breakAfter: 'avoid' }}>
        {title}
      </h3>
      {filled.map(([key, items]) => (
        <div key={key} className="analysis-feedback-group">
          <strong
            style={{ display: 'block', marginBottom: 4, fontSize: typography.fontSizeSecondary }}
          >
            {labels[key] ?? key}
          </strong>
          <Claims items={items} testId={`${testId}-${key}`} />
        </div>
      ))}
    </section>
  );
}

const cardRow: CSSProperties = { margin: 0, padding: 0, listStyle: 'none' };
const actionCard: CSSProperties = {
  display: 'grid',
  gap: 10,
  alignContent: 'space-between',
  padding: '12px 14px',
  border: `1px solid ${colors.borderSecondary}`,
  borderRadius: radius.controlSm,
  background: colors.bgLayout,
  minWidth: 0,
};

/**
 * 후속 영업 제안 글마다 그 회사의 일정 제안을 짝지어 한 카드에 둔다(제안 글에 회사 이름이 들어 있을 때만).
 * 짝이 없는 일정 제안은 따로 돌려준다. 같은 일정 제안을 두 카드에 넣지 않는다.
 */
export function pairSuggestions(next: FeedbackClaim[], suggestions: AssistantSuggestion[]) {
  const left = [...suggestions];
  const cards = next.map((claim) => {
    const index = left.findIndex((item) => item.name !== '' && claim.text.includes(item.name));
    return { claim, suggestion: index < 0 ? null : left.splice(index, 1)[0] };
  });
  return { cards, rest: left };
}

/** 받은 분석의 "이번 주 먼저 할 일": 후속 영업 제안 글 + 일정 제안([일정 등록])을 가로 카드로. */
export function FeedbackActions({ feedback }: { feedback: AnalysisFeedback }) {
  const suggestions = feedback.suggestions ?? [];
  const { cards, rest } = pairSuggestions(feedback.next, suggestions);
  if (cards.length === 0 && rest.length === 0) return null;
  return (
    <section data-testid="feedback-actions" style={{ display: 'grid', gap: 8 }}>
      {cards.length > 0 ? (
        <h3 style={{ margin: 0, fontSize: typography.fontSize }}>{t.nextTitle}</h3>
      ) : null}
      {suggestions.length > 0 ? <span style={secondary}>{t.suggestionsNote}</span> : null}
      {cards.length > 0 ? (
        <ul data-testid="feedback-next" className="analysis-feedback-cards" style={cardRow}>
          {cards.map(({ claim, suggestion }, index) => (
            <li key={`feedback-next-${index}`} style={actionCard}>
              <span>{claim.text}</span>
              {suggestion ? (
                <ul data-testid="feedback-next-schedule" style={cardRow}>
                  <SuggestionItem item={suggestion} source="ANALYSIS" />
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {rest.length > 0 ? (
        <section data-testid="feedback-suggestions" style={{ display: 'grid', gap: 6 }}>
          <strong style={{ fontSize: typography.fontSizeSecondary }}>{t.suggestionsTitle}</strong>
          <ul className="analysis-feedback-cards" style={cardRow}>
            {rest.map((item) => (
              <li key={item.oppId} style={actionCard}>
                <ul style={cardRow}>
                  <SuggestionItem item={item} source="ANALYSIS" />
                </ul>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}

function Compared({ feedback }: { feedback: AnalysisFeedback }) {
  const compared = feedback.comparedToPrevious;
  if (!compared) return null;
  return (
    <p data-testid="feedback-compared" style={{ ...secondary, margin: 0 }}>
      {t.compareTitle(compared.previousFrom, compared.previousTo)}:{' '}
      {compared.rows
        .map((row) => {
          const diff = row.current - row.previous;
          const arrow = diff > 0 ? `↑${diff}` : diff < 0 ? `↓${-diff}` : '—';
          return `${t.compareKeys[row.key] ?? row.key} ${row.current} (${arrow})`;
        })
        .join(' · ')}
    </p>
  );
}

/** 받은 분석의 읽을거리: 거절 · 성과 요인(넓으면 두 칸으로 흐름)과 접어 둔 근거 · 판단 보류 · 받은 날. */
export function FeedbackReading({ feedback }: { feedback: AnalysisFeedback }) {
  const evidence = [
    ...(feedback.lookBack ?? []),
    ...Object.values(feedback.failure).flat(),
    ...Object.values(feedback.success).flat(),
    ...feedback.next,
  ].filter((item) => item.evidence.length > 0);
  return (
    <>
      <div className="analysis-feedback-columns" data-testid="feedback-columns">
        <Part
          title={t.failureTitle}
          parts={feedback.failure}
          labels={t.parts}
          testId="feedback-failure"
        />
        <Part
          title={t.successTitle}
          parts={feedback.success}
          labels={t.successParts}
          testId="feedback-success"
        />
      </div>
      <details
        data-testid="feedback-support-toggle"
        style={{ paddingTop: 10, borderTop: '1px solid ' + colors.borderSecondary }}
      >
        <summary style={{ cursor: 'pointer', color: colors.textSecondary }}>
          {t.supportTitle}
        </summary>
        <div style={{ display: 'grid', gap: 12, paddingTop: 10 }}>
          {evidence.length > 0 ? (
            <section style={{ display: 'grid', gap: 6 }}>
              <h3 style={{ margin: 0, fontSize: typography.fontSizeSecondary }}>
                {t.evidenceTitle}
              </h3>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
                {evidence.map((item, index) => (
                  <li key={index} data-testid="feedback-evidence" style={secondary}>
                    <div>{item.text}</div>
                    <div>{t.evidence(item.evidence)}</div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {(feedback.lookBack ?? []).length > 0 ? (
            <section data-testid="feedback-look-back" style={{ display: 'grid', gap: 6 }}>
              <h3 style={{ margin: 0, fontSize: typography.fontSize }}>{t.lookBackTitle}</h3>
              {feedback.lookBackFrom ? (
                <span style={secondary}>{t.lookBackFrom(feedback.lookBackFrom)}</span>
              ) : null}
              <Claims items={feedback.lookBack ?? []} testId="feedback-look-back-items" />
            </section>
          ) : null}
          {feedback.heldBack.length > 0 ? (
            <section data-testid="feedback-held-back" style={{ display: 'grid', gap: 4 }}>
              <strong style={{ fontSize: typography.fontSizeSecondary }}>{t.heldBackTitle}</strong>
              <ul style={{ ...secondary, margin: 0, paddingLeft: 18 }}>
                {feedback.heldBack.map((item, index) => (
                  <li key={`held-${index}`}>{item}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <Compared feedback={feedback} />
          <p data-testid="feedback-generated" style={{ ...secondary, margin: 0 }}>
            {t.generated(
              feedback.generatedAt.slice(0, 10),
              feedback.costUsd === null ? null : `$${feedback.costUsd.toFixed(4)}`,
            )}
          </p>
        </div>
      </details>
    </>
  );
}

/** 받은 분석 본문 전체(할 일 → 읽을거리). #918 지난 분석도 같은 모양으로 보인다. */
export function FeedbackBody({ feedback }: { feedback: AnalysisFeedback }) {
  return (
    <>
      <FeedbackActions feedback={feedback} />
      <FeedbackReading feedback={feedback} />
    </>
  );
}

/** (#974) 영업 분석 머리의 [AI 분석 받기 ↓]가 찾아오는 자리. */
export const ANALYSIS_FEEDBACK_ID = 'analysis-feedback';

export interface AnalysisFeedbackCardProps {
  period: AnalysisPeriod;
  /** 영업 분석을 다시 읽을 때 함께 다시 읽는다. */
  reloadKey?: number;
}

export default function AnalysisFeedbackCard({ period, reloadKey = 0 }: AnalysisFeedbackCardProps) {
  const { staffKey, canRecord } = useFrame();
  // 읽은 값은 어느 기간·몇 번째 다시 읽기의 것인지와 함께 둔다(다른 기간의 값은 보이지 않는다).
  const key = `${period.from ?? ''}~${period.to ?? ''}#${reloadKey}`;
  const [loaded, setLoaded] = useState<{ key: string; state: FeedbackState } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ key: string; text: string } | null>(null);
  const state = loaded?.key === key ? loaded.state : null;

  useEffect(() => {
    const controller = new AbortController();
    getSalesFeedback(controller.signal, period)
      .then((envelope) => setLoaded({ key, state: envelope.data }))
      .catch(() => {
        // 저장본을 못 읽어도 분석 화면의 나머지는 그대로 보인다. 카드는 빈 상태로 둔다.
        if (!controller.signal.aborted)
          setLoaded({ key, state: { feedback: null, current: false, switchOn: false } });
      });
    return () => controller.abort();
    // key가 period·reloadKey를 대신한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function ask() {
    if (!staffKey || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const envelope = await requestSalesFeedback(period, Boolean(state?.feedback), staffKey);
      setLoaded({
        key,
        state: { feedback: envelope.data.feedback, current: true, switchOn: true },
      });
    } catch (error) {
      setMessage({
        key,
        text:
          error instanceof ApiError ? `${error.body.message} ${error.body.nextAction}` : t.failed,
      });
    } finally {
      setBusy(false);
    }
  }
  const messageText = message?.key === key ? message.text : '';

  const feedback = state?.feedback ?? null;
  const locked = !state?.switchOn || !staffKey || !canRecord;
  const buttonText = feedback ? t.refresh : t.request;
  return (
    <>
      <section
        id={ANALYSIS_FEEDBACK_ID}
        tabIndex={-1}
        aria-labelledby="analysis-feedback-title"
        className="sales-analysis-feedback"
        data-testid="analysis-feedback"
        data-feedback-state={feedback ? 'ready' : 'empty'}
        // 바로가기로 내려왔을 때 카드가 화면 맨 위에 딱 붙지 않게 조금 띄운다.
        style={{ ...box, scrollMarginTop: 16 }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 }}>
          <h2
            id="analysis-feedback-title"
            style={{ margin: 0, fontSize: typography.fontSizeCardTitle }}
          >
            {t.title}
          </h2>
          {feedback ? (
            <span data-testid="feedback-ai-tag" style={secondary}>
              {t.aiTag}
            </span>
          ) : null}
        </div>
        {!feedback ? <p style={{ ...secondary, margin: 0 }}>{t.intro}</p> : null}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Button
            type={feedback ? 'default' : 'primary'}
            disabled={locked || busy || state === null}
            onClick={() => void ask()}
            data-testid="feedback-request"
          >
            {buttonText} <PaidTag onPrimary={!feedback} />
          </Button>
          {feedback && state && !state.current ? (
            <span data-testid="feedback-stale" style={secondary}>
              {t.stale}
            </span>
          ) : null}
          {busy ? <span style={secondary}>{t.loading}</span> : null}
          {state && !state.switchOn ? (
            <span data-testid="feedback-switch-off" style={secondary}>
              {t.switchOff}
            </span>
          ) : state && !staffKey ? (
            <span style={secondary}>{t.needStaff}</span>
          ) : null}
        </div>
        {messageText ? (
          <p role="alert" style={{ color: colors.error, margin: 0 }}>
            {messageText}
          </p>
        ) : null}
        {feedback ? (
          <FeedbackActions feedback={feedback} />
        ) : state ? (
          <p style={{ ...secondary, margin: 0 }}>{t.empty}</p>
        ) : null}
      </section>
      {feedback ? (
        <section
          aria-label={t.readingLabel}
          className="sales-analysis-reading"
          data-testid="analysis-feedback-reading"
          style={box}
        >
          <FeedbackReading feedback={feedback} />
        </section>
      ) : null}
    </>
  );
}
