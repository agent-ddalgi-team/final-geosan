// 대시보드 "오늘 확인할 것" 칸 맨 위의 오늘 정리(#743, PM 결정 2026-11-14).
// 화면이 열리면 저절로 한 번 부른다(단추 없음). 서버가 하루(한국 날짜) 한 번만 AI를 부르고 같은 날은 기억해 둔 글을 준다.
// 예: "- 화 11/18 A정밀 방문 → 근처 1.5km B금속(관심)도 들르세요" + "AI가 쓴 글 · 확인 필요" + 근거 회사 링크.
// 스위치가 꺼져 있거나 담당자를 고르지 않았으면 대시보드가 이 부품을 그리지 않는다(부르지도 않는다).
// 정리할 것이 없으면(ASSISTANT_NO_RECORDS) 아무것도 보이지 않고, 그 밖의 실패는 한 줄로 알린다.
// (#1044) 글이 "# 먼저 할 일 / 1. 회사 — 할 일 / 이유: / 첫마디:" 모양이면 묶음 제목·번호·이유 줄로 그리고
// 회사 이름을 글 안에서 상세 링크로 바꾼다(아래 근거 회사 줄은 그때 뺀다). 모양이 아니면 지금처럼 글 그대로.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAssistantDaily } from '../../api/assistant';
import type { AssistantSource, DailyBrief } from '../../api/assistant';
import { ApiError } from '../../api/client';
import { assistantTexts as texts, errorTexts } from '../../labels/ko';
import { accent, colors, radius, statusPalette, typography } from '../../theme/tokens';
import { parseDailyBrief, splitByNames } from './dailyBrief';
import type { DailyItem, DailySection } from './dailyBrief';

const secondary = { color: colors.textSecondary, fontSize: typography.fontSizeSecondary } as const;
const NOTHING_TO_SUMMARISE = 'ASSISTANT_NO_RECORDS';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; brief: DailyBrief }
  | { kind: 'empty' }
  | { kind: 'error'; detail: string };

export default function AssistantDaily({ staffKey }: { staffKey: string }) {
  const [state, setState] = useState<{ key: string; value: State } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getAssistantDaily(staffKey, controller.signal)
      .then((envelope) => {
        if (!controller.signal.aborted) {
          setState({ key: staffKey, value: { kind: 'ready', brief: envelope.data } });
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        if (caught instanceof ApiError && caught.body.kind === NOTHING_TO_SUMMARISE) {
          setState({ key: staffKey, value: { kind: 'empty' } });
          return;
        }
        const detail = caught instanceof ApiError ? caught.body.message : errorTexts.network;
        setState({ key: staffKey, value: { kind: 'error', detail } });
      });
    return () => controller.abort();
  }, [staffKey]);

  const current: State = state?.key === staffKey ? state.value : { kind: 'loading' };
  if (current.kind === 'empty') return null;
  if (current.kind === 'loading') {
    return (
      <span data-testid="assistant-daily-loading" role="status" style={secondary}>
        {texts.dailyLoading}
      </span>
    );
  }
  if (current.kind === 'error') {
    return (
      <p data-testid="assistant-daily-error" style={{ margin: 0, ...secondary }}>
        {texts.dailyFailed} ({current.detail})
      </p>
    );
  }
  const { brief } = current;
  const sections = parseDailyBrief(brief.summary);
  return (
    <div
      data-testid="assistant-daily"
      aria-live="polite"
      style={{
        display: 'grid',
        gap: 6,
        padding: 12,
        border: `1px solid ${colors.borderSecondary}`,
        borderRadius: radius.md,
        background: colors.bgLayout,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 }}>
        <strong>{texts.dailyTitle}</strong>
        <span
          data-testid="assistant-daily-mark"
          style={{
            padding: '2px 8px',
            borderRadius: radius.sm,
            background: statusPalette.wait.bg,
            color: statusPalette.wait.fg,
            fontSize: typography.fontSizeSecondary,
          }}
        >
          {texts.dailyMark}
        </span>
      </div>
      {sections ? (
        <div data-testid="assistant-daily-text" style={{ display: 'grid', gap: 14, marginTop: 4 }}>
          {sections.map((section, index) => (
            <Section key={`${index}-${section.title}`} section={section} sources={brief.sources} />
          ))}
        </div>
      ) : (
        <p data-testid="assistant-daily-text" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
          {brief.summary}
        </p>
      )}
      {!sections && brief.sources.length > 0 ? (
        <p data-testid="assistant-daily-sources" style={{ margin: 0, ...secondary }}>
          {texts.sourcesLabel}{' '}
          {brief.sources.map((source, index) => (
            <span key={source.oppId}>
              {index > 0 ? ' · ' : null}
              <Link to={`/opportunities/${encodeURIComponent(source.oppId)}`}>{source.name}</Link>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/** 글 안의 회사 이름을 상세 링크로. 근거 회사(서버가 고른 목록)에 있는 이름만 바꾼다. */
function Named({ text, sources }: { text: string; sources: AssistantSource[] }) {
  return (
    <>
      {splitByNames(text, sources).map((part, index) =>
        typeof part === 'string' ? (
          <span key={index}>{part}</span>
        ) : (
          <Link key={index} to={`/opportunities/${encodeURIComponent(part.oppId)}`}>
            {part.name}
          </Link>
        ),
      )}
    </>
  );
}

function Section({ section, sources }: { section: DailySection; sources: AssistantSource[] }) {
  return (
    <section data-testid="assistant-daily-section" style={{ display: 'grid', gap: 8 }}>
      {section.title ? (
        <h4
          style={{
            margin: 0,
            fontSize: typography.fontSizeSecondary,
            fontWeight: 700,
            color: accent.text,
          }}
        >
          {section.title}
        </h4>
      ) : null}
      <div style={{ display: 'grid', gap: 10 }}>
        {section.items.map((item, index) => (
          <Item key={index} item={item} sources={sources} />
        ))}
      </div>
    </section>
  );
}

function Item({ item, sources }: { item: DailyItem; sources: AssistantSource[] }) {
  if (item.kind === 'step') {
    // "회사 — 할 일": 앞 조각(회사)을 굵게. 줄표가 없으면 줄 전체를 한 덩어리로 둔다.
    const cut = item.head.search(/\s[—–-]\s/);
    const lead = cut > 0 ? item.head.slice(0, cut) : item.head;
    const rest = cut > 0 ? item.head.slice(cut).replace(/^\s[—–-]\s/, '') : '';
    return (
      <div
        data-testid="assistant-daily-step"
        style={{ display: 'grid', gridTemplateColumns: '24px 1fr', columnGap: 10 }}
      >
        <span
          aria-hidden
          style={{
            width: 24,
            height: 24,
            borderRadius: '50%',
            background: accent.bg,
            color: accent.onBg,
            fontSize: 13,
            fontWeight: 700,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          {item.number}
        </span>
        <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
          <div>
            <strong>
              <Named text={lead} sources={sources} />
            </strong>
            {rest ? (
              <>
                <span style={{ color: colors.textDimmed }}> · </span>
                <Named text={rest} sources={sources} />
              </>
            ) : null}
          </div>
          {item.reason ? (
            <div data-testid="assistant-daily-reason" style={secondary}>
              <span style={{ fontWeight: 600 }}>{texts.dailyReasonLabel}</span> {item.reason}
            </div>
          ) : null}
          {item.opener ? (
            <div
              data-testid="assistant-daily-opener"
              style={{
                ...secondary,
                color: colors.text,
                background: colors.bgContainer,
                borderLeft: `3px solid ${accent.bright}`,
                borderRadius: radius.sm,
                padding: '6px 10px',
              }}
            >
              <span style={{ fontWeight: 600, color: accent.text }}>{texts.dailyOpenerLabel}</span>{' '}
              “{item.opener}”
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <div
      data-testid={item.kind === 'bullet' ? 'assistant-daily-bullet' : 'assistant-daily-line'}
      style={{ display: 'flex', gap: 8, ...secondary, color: colors.text }}
    >
      {item.kind === 'bullet' ? (
        <span aria-hidden style={{ color: accent.bright }}>
          •
        </span>
      ) : null}
      <span>
        <Named text={item.text} sources={sources} />
      </span>
    </div>
  );
}
