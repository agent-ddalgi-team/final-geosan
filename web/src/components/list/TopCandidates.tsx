// 거래처 후보 화면 맨 위 "먼저 볼 후보"(#972에서 영업 홈에 생겼고, #1027 PM 결정 2026-11-30으로 이 화면 맨 위로 옮겼다:
// 후보는 후보 화면에서 보고, 영업 홈은 오늘 할 일과 진행 중인 회사에 집중한다).
// 거래처 후보 목록이 처음 열릴 때와 같은 조건·정렬(추천 순, 관심으로 고른 회사 빼기)로 목록 응답을 한 번 불러
// 맨 위 3곳을 카드로 보인다. 아래 목록에서 공정·지역·정렬을 무엇으로 고르든 이 칸은 같은 3곳이다.
// #1036(PM 결정 2026-11-30): 목록에서 [관심]을 누른 회사는 이 칸에서 바로 빼고(hiddenIds), 다음 후보를 다시 읽어
// 3곳을 채운다(refreshKey). 검색 중 · 제외한 회사 보기에서는 목록 화면이 이 칸을 아예 그리지 않는다.
// 목록 화면의 API 함수(getOpportunities)·카드 타입을 그대로 쓰고 새 서버 경로는 없다.
//   01  회사 이름(누르면 상세)  /  품목 · 확정된 공정  /  추천 근거 한 줄  /  꼬리표 1개
// 이 칸은 곁들이는 칸이다(명세 3장): 못 읽거나 후보가 없으면 오류를 띄우지 않고 이 칸만 그리지 않는다.
// 후보 목록의 오류·빈 상태는 바로 아래 목록이 보여 준다.
// 이미 거래처 후보 화면이므로 영업 홈에 있을 때의 "후보 모두 보기" 링크는 두지 않는다.
// 가상 회사는 꼬리표 1개와 별도로 "가상 사례" 표시를 늘 붙인다(가상 데이터 표시 규칙).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getOpportunities } from '../../api/client';
import type { OpportunityCard } from '../../api/types';
import {
  candidateSearch,
  cardRows,
  contactBuckets,
  listFilters,
  listTop as t,
  supplyTierLabels,
} from '../../labels/ko';
import { LIST_PATH } from '../../paths';
import { colors, homePalette, radius, spacing, tagPalette, typography } from '../../theme/tokens';
import { formatMonthDay } from '../../utils/time';
import StatusTag from '../common/StatusTag';

/** 보이는 후보 수(화면 모양값). */
export const TOP_COUNT = 3;
/** 목록 화면의 기본 조건: 추천 순(근거 상태 묶음 순) + 관심으로 고른 회사 빼기(#675). */
export const TOP_FILTERS = { sort: 'contact', hideBookmarked: 'true' } as const;

interface Loaded {
  items: OpportunityCard[];
  processNames: Record<string, string>;
}

/** 서버가 만든 카드 제목 "회사 · 기회(품목) 이름"을 회사와 품목으로 나눈다. 구분이 없으면 전체가 회사 이름. */
export function splitTitle(title: string): { company: string; item: string | null } {
  const at = title.indexOf(' · ');
  if (at < 0) return { company: title, item: null };
  return { company: title.slice(0, at), item: title.slice(at + 3).trim() || null };
}

/** 꼬리표 1개: 공급망 위치(AI 추정) → 거산에서 거리 → 들어온 날 → 공정 적합도 순으로 처음 있는 것. */
export function topTag(card: OpportunityCard): string | null {
  if (card.supplyTier === 'TIER2_3' || card.supplyTier === 'TIER1') {
    return supplyTierLabels.tag[card.supplyTier];
  }
  if (typeof card.distanceKm === 'number') return listFilters.cardDistance(card.distanceKm);
  const ingestedOn = formatMonthDay(card.ingestedAt);
  if (ingestedOn) return candidateSearch.ingestedOn(ingestedOn);
  if (card.fitLevel) return contactBuckets.fit[card.fitLevel];
  return null;
}

interface Props {
  /** 이 화면에서 방금 [관심]을 누른 회사. 다시 읽은 응답이 오기 전에도 바로 뺀다. */
  hiddenIds?: readonly string[];
  /** 값이 바뀌면 맨 위 3곳을 다시 읽는다([관심]을 누르거나 풀었을 때). */
  refreshKey?: number;
}

const NO_IDS: readonly string[] = [];

export default function TopCandidates({ hiddenIds = NO_IDS, refreshKey = 0 }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getOpportunities(1, TOP_COUNT, controller.signal, TOP_FILTERS)
      .then((envelope) => {
        if (controller.signal.aborted) return;
        setLoaded({
          items: envelope.data.slice(0, TOP_COUNT),
          processNames: Object.fromEntries(
            (envelope.meta.processCounts ?? []).map((row) => [row.processCode, row.processName]),
          ),
        });
      })
      .catch(() => {
        // 처음에 못 읽으면 읽은 것이 없어 이 칸만 숨는다(위 설명). 값을 지어내지 않고, 거래처 후보 화면 전체를
        // 오류로 만들지 않는다. 다시 읽기(#1036)가 실패하면 앞서 읽은 카드를 그대로 둔다 — [관심]을 누른 회사는
        // 아래에서 이미 뺐으므로 틀린 회사가 보이지 않고, 빈자리만 채워지지 않는다.
      });
    return () => controller.abort();
  }, [refreshKey]);

  const items = (loaded?.items ?? []).filter((card) => !hiddenIds.includes(card.oppId));
  if (!loaded || items.length === 0) return null;

  return (
    <section
      aria-labelledby="list-top-title"
      data-testid="list-top"
      style={{
        display: 'grid',
        gap: 14,
        alignContent: 'start',
        boxSizing: 'border-box',
        minWidth: 0,
        background: colors.bgContainer,
        border: `1px solid ${colors.borderSecondary}`,
        borderRadius: radius.card,
        padding: spacing.cardPadding,
        // 바로 아래 목록 칸(조건 줄 + 표)과의 사이. 이 칸이 안 그려지면 사이도 생기지 않는다.
        marginBottom: spacing.cardGap,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 }}>
        <h2 id="list-top-title" style={{ fontSize: typography.fontSizeCardTitle, margin: 0 }}>
          {t.title}
        </h2>
        <span style={{ color: homePalette.muted, fontSize: typography.fontSizeSecondary }}>
          {t.hint(items.length)}
        </span>
      </div>
      <ol
        style={{
          listStyle: 'none',
          margin: 0,
          padding: 0,
          display: 'grid',
          // 늘 한 줄이다. 넓으면 세 칸이 폭을 나눠 쓰고, 좁으면(영업 코치 칸을 펼친 좁은 창) 아래로 쌓지 않고
          // 옆으로 넘겨 본다 — 세로로 쌓이면 이 칸이 아래 목록을 화면 밖으로 밀어낸다(#1027 뒤 확인).
          gridAutoFlow: 'column',
          gridAutoColumns: 'minmax(220px, 1fr)',
          overflowX: 'auto',
          gap: 12,
          // 옆으로 넘길 때 카드 테두리 · 초점 테두리가 잘리지 않게 아래 여백을 둔다.
          paddingBottom: 4,
        }}
        // 옆으로 넘길 수 있는 줄은 키보드로도 닿아야 한다.
        tabIndex={0}
        aria-label={t.title}
        data-testid="list-top-row"
      >
        {items.map((card, index) => {
          const { company, item } = splitTitle(card.title);
          // 공정은 확정된 것만(목록 카드의 공정 꼬리표와 같은 규칙, #659). AI가 제안만 한 공정은 적지 않는다.
          const processes = (card.confirmedProcessCodes ?? [])
            .map((code) => loaded.processNames[code])
            .filter((name): name is string => Boolean(name));
          const sub = [item, ...processes].filter(Boolean).join(' · ');
          const tag = topTag(card);
          return (
            <li
              key={card.oppId}
              data-testid="list-top-card"
              style={{
                display: 'grid',
                gap: 6,
                alignContent: 'start',
                justifyItems: 'start',
                minWidth: 0,
                border: `1px solid ${colors.borderSecondary}`,
                borderRadius: radius.card,
                padding: 16,
              }}
            >
              <span
                data-testid="list-top-number"
                aria-hidden="true"
                style={{
                  fontSize: typography.fontSizeSecondary,
                  fontWeight: 700,
                  color: tagPalette.accent.fg,
                  background: tagPalette.accent.bg,
                  borderRadius: radius.tag,
                  padding: '2px 8px',
                }}
              >
                {t.number(index + 1)}
              </span>
              <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                <Link
                  to={`${LIST_PATH}/${encodeURIComponent(card.oppId)}`}
                  data-testid="list-top-name"
                  style={{ fontWeight: 600, color: colors.text, overflowWrap: 'anywhere' }}
                >
                  {company}
                </Link>
                {card.isVirtual ? (
                  <StatusTag tone="wait" data-testid="list-top-virtual">
                    {cardRows.virtualTag}
                  </StatusTag>
                ) : null}
              </span>
              {sub ? (
                <span
                  data-testid="list-top-sub"
                  style={{ color: homePalette.muted, fontSize: typography.fontSizeSecondary }}
                >
                  {sub}
                </span>
              ) : null}
              {card.reason.trim() ? (
                <p
                  data-testid="list-top-reason"
                  title={card.reason}
                  style={{
                    margin: 0,
                    color: colors.textSecondary,
                    fontSize: typography.fontSizeSecondary,
                    // 길면 두 줄까지만(전체 문장은 손을 올리면 보이고, 상세에서 읽는다).
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {card.reason}
                </p>
              ) : null}
              {tag ? (
                <StatusTag tone="ask" data-testid="list-top-tag">
                  {tag}
                </StatusTag>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
