// 추천 목록(S1, BR10.1·BR10.7): 공정·지역·산업 선택란 + 회사 이름 검색 + 정렬 + 순위 순 카드 + 쪽 넘김(20건씩) + 다섯 상태.
// 조건은 모두 주소(`?process=&region=&industry=`, 대시보드에서 넘어올 때는 `?stage=`·`?filter=`·`?q=`)에 남겨
// 새로 고침·공유해도 유지되고, 서버에 그대로 보낸다. 서버가 순위를 조건 안 번호로 다시 매긴다.
// 공정은 선택란이다(#361). 공정을 고르기 전에는 공정별 묶음으로 보인다(#383, 2026-11-07 PM 결정; #368의 빈 목록을 바꿈):
//   주소에 공정이 없으면 서버가 준 공정 선택지 가운데 회사가 있는 공정마다 `process=<코드>`로 따로 불러 묶음으로 보인다.
//   묶음 안 번호는 그 공정 안 순위 그대로이고, 서로 다른 공정을 한 줄 순위로 섞지 않는다. 지역·산업은 묶음 보기에서도 고를 수 있다.
//   마지막으로 본 선택(공정 하나 또는 묶음 보기)은 이 브라우저가 기억해, 공정 없이 열면 그것으로 연다. 프로그램이 공정을 대신 고르지 않는다.
// 대시보드 건수로 넘어온 목록은 공정 선택란 없이 전체(공정 섞임)이다. 재접촉 탭은 뒤 단위라 만들지 않는다.
// 검색(#361): 주소에 `q=검색어`가 있으면 고른 조건과 상관없이 전체 후보에서 찾는다(서버에는 검색어만 보낸다).
//   검색해도 주소의 다른 값(view=all·bookmarked 등)은 지우지 않는다(#719). 검색 중에는 읽지 않을 뿐이다.
//   [검색 지우기]는 검색하기 직전의 주소로 돌아간다. 직전 주소는 주소 기록(history state)에 실어 새로 고침해도 남는다.
// 정렬(#361·#516·#610·#675): "추천 순"(기본, 서버로 `sort=contact` = 근거 상태 묶음 순)과 "최근 들어온 순"(`?sort=recent`).
//   추천 순에서는 묶음이 바뀌는 자리에 "근거 있음 30곳"·"근거 조금 25곳"·"홈페이지 없음 81곳"·"조사 전 44곳"·"끝난 회사 ○곳"
//   제목을 끼운다(공정별 묶음 안에서도).
// 관심으로 고른 회사 빼기(#675, PM 결정 2026-11-13): 평소 목록(공정 하나·공정별 묶음·전체 보기)은 신규 기업을 찾는 곳이라
//   관심으로 고른 회사를 싣지 않는다(서버로 `hideBookmarked=true`). 목록 머리의 "관심 기업도 함께 보기" 스위치를 켜면
//   주소에 `?withBookmarked=true`가 남고 지금처럼 섞어 본다. [관심]을 누르면 그 카드가 목록에서 빠지고 안내 한 줄이 보인다.
// 가까운 순(#666): 주소 `?sort=distance`, 서버에도 `sort=distance`. 거리 범위는 `?maxDistanceKm=50`(선택지는 /config/ui).
//   서버가 전체 후보의 거리를 본 뒤 거르고 정렬한다(#658). 카드에는 "거산에서 8.2km" 꼬리표가 붙는다.
// "관심 기업" 보기(#357): 주소 `?bookmarked=true`면 관심으로 고른 회사만 보이고, 검토 의견 거르기는 `&opinion=`으로 남는다.
// "제외한 회사" 보기(#536): 주소 `?excluded=true`면 검토 대상 제외로 저장한 회사만 보인다(서버에는 `opinion=NOT_TARGET`).
// 새 후보 발굴 창(#972): 목록 머리 [새 후보 발굴] 또는 주소 `?newCandidates=1`(왼쪽 메뉴 [＋ 새 후보 발굴])로 연다.
//   가운데 뜨는 창이고, 닫으면 주소에서 `newCandidates`만 지운다. 관심 기업 화면에는 없다.
// 관심 기업 보기도 공정 선택란 없이 전체에서 거른다(대시보드 "관심 기업 N곳"과 곳 수가 같아야 해서).
// 먼저 볼 후보(#1027, PM 결정 2026-11-30): 거래처 후보 화면(view="all") 제목 바로 아래 · 조건 줄 위에 추천 순 맨 위 3곳 카드.
//   #1036: 검색 중 · 제외한 회사 보기에서는 없고, 목록에서 [관심]을 누른 회사는 바로 빠진다.
//   영업 홈에 있던 칸을 옮겼다. 목록과 따로 한 번 불러오고(추천 순 · 관심 기업 빼기 · 3곳), 고른 조건을 따르지 않는다.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Button, Modal, Pagination, Switch, Typography } from 'antd';
import { getOpportunities } from '../api/client';
import { BOOKMARKS_PATH } from '../paths';
import type { Meta, OpportunityCard as CardData } from '../api/types';
import FiveStates from '../components/common/FiveStates';
import { useFrame, VIEWER_KEY } from '../components/frame/FrameContext';
import ExportButton from '../components/list/ExportButton';
import CompanyAddBox from '../components/list/CompanyAddBox';
import IngestForm from '../components/list/IngestForm';
import IngestSummary from '../components/list/IngestSummary';
import { useIngestOptions } from '../components/list/useIngestOptions';
import ListFilterBar from '../components/list/ListFilterBar';
import type { ListSort } from '../components/list/ListFilterBar';
import {
  FLAT_VIEW_CHOICE,
  GROUPED_VIEW_CHOICE,
  readLastProcess,
  storeLastProcess,
} from '../components/list/lastProcess';
import BucketedCards from '../components/list/BucketedCards';
import { bucketRest } from '../components/list/bucketRemainder';
import ListColumnHead from '../components/list/ListColumnHead';
import NoOpinionStrip, { NO_OPINION_FILTER } from '../components/list/NoOpinionStrip';
import ListViewBar, { isOpinionFilter } from '../components/list/ListViewBar';
import { withoutMoved } from '../components/list/movedToBookmarks';
import OpportunityCard from '../components/list/OpportunityCard';
import TopCandidates from '../components/list/TopCandidates';
import { useProcessGroups } from '../components/list/useProcessGroups';
import {
  bookmarkList,
  contactBuckets,
  excludedList,
  frame,
  listFilters,
  listSearch,
  listSimple,
  pagination,
  states,
} from '../labels/ko';
import { colors, listTheme, spacing, typography } from '../theme/tokens';

export const PAGE_SIZE = 20;
/** 가져오는 중일 때 진행을 서버에서 다시 읽는 간격(밀리초). 약속에 값이 없어 화면이 정한 5초다. */
export const INGEST_POLL_MS = 5000;

/** 새 후보 발굴 창을 열어 달라는 주소 값(`?newCandidates=1`). 왼쪽 메뉴 [＋ 새 후보 발굴]이 붙여서 보낸다(#972). */
const NEW_CANDIDATES_PARAM = 'newCandidates';

/** 검색하기 직전의 주소(물음표 뒤 조건)를 주소 기록에 실을 때 쓰는 이름. */
const SEARCH_RETURN_KEY = 'searchReturn';

/** 주소 기록에 실린 "검색하기 직전의 주소"를 읽는다. 없거나 글자가 아니면 null(직전 주소를 모름). */
function readSearchReturn(state: unknown): string | null {
  if (typeof state !== 'object' || state === null) return null;
  const value = (state as Record<string, unknown>)[SEARCH_RETURN_KEY];
  return typeof value === 'string' ? value : null;
}

interface Result {
  key: string;
  items?: CardData[];
  meta?: Meta;
  error?: unknown;
}

/** 같은 화면을 두 메뉴가 쓴다(#762): 신규 거래처 찾기(all)와 관심 기업(bookmarks). */
export type ListView = 'all' | 'bookmarks';

export default function OpportunityListPage({ view = 'all' }: { view?: ListView }) {
  const { config, setBannerMeta, staffKey } = useFrame();
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  // 검색어(#361). 빈 글자·공백만 있는 값은 검색이 아닌 것으로 읽는다.
  const qParam = params.get('q');
  const q = qParam && qParam.trim() ? qParam : null;
  const searching = q !== null;
  // 검색 중에는 전체 후보에서 찾으므로 주소에 다른 조건이 같이 적혀 있어도 읽지 않는다(서버에는 검색어만 간다).
  const condition = (key: string) => (searching ? null : params.get(key));
  const process = condition('process');
  const region = condition('region');
  const industry = condition('industry');
  const stage = condition('stage');
  const filter = condition('filter');
  // 정렬(#516·#666)은 주소 `?sort=recent`·`?sort=distance`로만 남긴다. 다른 값은 추천 순으로 읽는다.
  const sortParam = condition('sort');
  const sort: ListSort =
    sortParam === 'recent' ? 'recent' : sortParam === 'distance' ? 'distance' : 'rank';
  // 거리 범위(#666): 설정 선택지에 있는 값만 읽는다. 없는 값은 "전체"로 읽어 서버 400을 피한다.
  const distancePresets = config?.distanceFilterPresetsKm ?? [];
  const distanceParam = Number(condition('maxDistanceKm'));
  const maxDistanceKm = distancePresets.includes(distanceParam) ? distanceParam : null;
  // "관심 기업"(#357)은 #762부터 왼쪽 메뉴의 따로 된 화면(`/bookmarks`)이다. 옛 주소 `?bookmarked=true`는
  // 경로에서 새 화면으로 옮겨 준다(router.tsx). 검색 중에도 관심 기업 화면이면 관심 기업 안에서 찾는다.
  // 이 화면을 바로 그린 예전 주소(`?bookmarked=true`)도 같은 보기로 읽는다. 검색 중에는 지금처럼 전체에서 찾는다.
  const bookmarked = (view === 'bookmarks' && !searching) || condition('bookmarked') === 'true';
  // "제외한 회사" 보기(#536)는 주소 `?excluded=true`로만 남긴다. 관심 기업 보기와 같이 켜지면 관심 기업 보기를 따른다.
  const excluded = !bookmarked && condition('excluded') === 'true';
  // 검토 의견 거르기는 관심 기업 보기에서만 쓴다(거르기 단추가 그 보기에만 있다). 표에 없는 값은 "전체 보기"로 읽는다.
  const opinionParam = condition('opinion');
  const opinion = bookmarked && isOpinionFilter(opinionParam) ? opinionParam : null;
  // 공정 선택란은 평소 목록에만 있다. 대시보드 건수로 넘어온 전체 목록·검색 결과·관심 기업 보기에는 없다.
  const processMode = !stage && !filter && !searching && !bookmarked && !excluded;
  // 전체 보기(#516): 평소 목록에서 공정을 고르지 않고 주소에 `view=all`이 있으면 묶지 않고 한 줄로 본다.
  const flat = processMode && !process && condition('view') === 'all';
  // 맨 위 "먼저 볼 후보"(#1027 · #1036): 거래처 후보 화면에서만, 검색 중 · 관심 기업 보기 · 제외한 회사 보기가 아닐 때.
  const showTop = view === 'all' && !searching && !bookmarked && !excluded;
  // 관심으로 고른 회사 빼기(#675): 평소 목록에서만, "함께 보기"(주소 `withBookmarked=true`)를 켜지 않았을 때.
  const withBookmarked = condition('withBookmarked') === 'true';
  const hideBookmarked = processMode && !withBookmarked;
  // 검색하기 직전의 주소. 대시보드에서 검색으로 바로 넘어왔으면 모른다(null).
  const searchReturn = readSearchReturn(location.state);
  const filterKey = [
    process,
    region,
    industry,
    stage,
    filter,
    q,
    sort === 'rank' ? '' : sort,
    maxDistanceKm === null ? '' : String(maxDistanceKm),
    bookmarked ? 'bookmarked' : '',
    excluded ? 'excluded' : '',
    opinion,
    // 서버 요청은 같지만 묶음 보기는 첫 응답의 카드를 버리므로, 전체 보기로 바꾸면 다시 불러야 한다.
    flat ? 'all' : '',
    hideBookmarked ? 'hide' : '',
  ]
    .map((v) => v ?? '')
    .join('|');

  // 조건이 바뀌면 1쪽부터 다시 본다.
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // 선택란의 선택지는 목록을 다시 불러오는 동안에도 사라지지 않게 마지막 응답의 meta를 기억한다.
  const [menu, setMenu] = useState<Meta | null>(null);
  const requestKey = `${filterKey}:${page}:${reload}`;

  // 서버에 보내는 조건. 묶음 보기의 묶음 요청도 이 모양에 `process`만 바꿔 보낸다.
  const baseFilters = useMemo(
    () => ({
      process,
      region,
      industry,
      stage,
      filter,
      q,
      // 추천 순은 근거 상태 묶음 순(#610·#675)으로 달라고 한다. 주소에는 남기지 않는다(주소에 sort가 없으면 추천 순).
      sort: sort === 'rank' ? 'contact' : sort,
      // 거리 범위(#666)는 골랐을 때만 보낸다.
      ...(maxDistanceKm !== null ? { maxDistanceKm: String(maxDistanceKm) } : {}),
      // 관심 기업 보기와 그 안의 검토 의견 거르기도 켰을 때만 보낸다.
      ...(bookmarked ? { bookmarked: 'true' } : {}),
      ...(opinion ? { opinion } : {}),
      // 제외한 회사 보기는 관심 조건 없이 최신 의견이 검토 대상 제외인 회사만 달라고 한다.
      ...(excluded ? { opinion: 'NOT_TARGET' } : {}),
      // 평소 목록은 관심으로 고른 회사를 빼 달라고 한다(#675). 곳 수도 뺀 뒤의 숫자로 온다.
      ...(hideBookmarked ? { hideBookmarked: 'true' } : {}),
    }),
    [
      process,
      region,
      industry,
      stage,
      filter,
      q,
      sort,
      maxDistanceKm,
      bookmarked,
      opinion,
      excluded,
      hideBookmarked,
    ],
  );

  // 이 응답을 보는 동안 [관심]을 눌러 관심 기업으로 옮긴 회사(#675). 다시 불러오면 서버가 빼서 주므로 비운다.
  const [moved, setMoved] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  // 안내 한 줄은 조건을 바꾸기 전까지 남긴다.
  const [movedNoticeKey, setMovedNoticeKey] = useState<string | null>(null);
  // 줄에서 검토 의견을 저장한 횟수(#981). 관심 기업 화면의 "의견 전" 띠가 곳 수를 다시 읽는 데 쓴다.
  const [opinionSaved, setOpinionSaved] = useState(0);
  const onOpinionSaved = useCallback(() => setOpinionSaved((count) => count + 1), []);
  // 맨 위 "먼저 볼 후보"(#1036): 이 화면에서 [관심]을 누른 회사는 바로 빼고(hidden), 누르거나 풀 때마다
  // 다시 읽게 한다(tick). 목록의 조건을 바꿔도 지우지 않는다 — 맨 위 칸은 조건과 상관없는 칸이다.
  const [topChange, setTopChange] = useState<{ hidden: string[]; tick: number }>({
    hidden: [],
    tick: 0,
  });

  useEffect(() => {
    const controller = new AbortController();
    getOpportunities(page, PAGE_SIZE, controller.signal, baseFilters)
      .then((envelope) => {
        setMenu(envelope.meta);
        const choices = envelope.meta.processCounts ?? [];
        const isChoice = (code: string | null) => choices.some((item) => item.processCode === code);
        if (processMode && choices.length > 0) {
          if (isChoice(process)) {
            // 다음에 공정 없이 목록을 열면 이 공정으로 바로 열리도록 기억한다.
            storeLastProcess(process);
          } else if (flat) {
            // 전체 보기(#516): 공정 상관없이 이 응답의 카드를 한 줄로 그대로 보이고, 그렇게 기억한다.
            storeLastProcess(FLAT_VIEW_CHOICE);
            setResult({ key: requestKey, items: envelope.data, meta: envelope.meta });
            return;
          } else {
            // 공정이 골라져 있지 않다(주소에 없거나 선택지에 없는 값). 프로그램이 공정을 대신 고르지 않는다(#368).
            const remembered = readLastProcess();
            const usable = isChoice(remembered);
            if (usable || process) {
              // 지난번에 본 공정이 있으면 그 공정으로, 없으면 주소의 틀린 공정만 지우고(묶음 보기) 다시 불러온다
              // (뒤로 가기 기록은 남기지 않는다).
              setParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  if (usable && remembered) next.set('process', remembered);
                  else next.delete('process');
                  return next;
                },
                { replace: true },
              );
              return;
            }
            if (remembered === FLAT_VIEW_CHOICE) {
              // 지난번에 전체 보기를 봤으면 그것으로 연다(주소에 view=all을 더해 다시 부른다. 기록은 남기지 않는다).
              setParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('view', 'all');
                  return next;
                },
                { replace: true },
              );
              return;
            }
            // 묶음 보기(#383): 기억이 없거나 묶음 보기이거나 더는 없는 공정이면 묶음 보기로 열고 그렇게 기억한다.
            // 이 응답의 카드(공정 섞임)는 쓰지 않고 선택지·곳 수만 쓴다. 묶음은 공정마다 따로 부른다.
            storeLastProcess(GROUPED_VIEW_CHOICE);
            setResult({ key: requestKey, items: [], meta: envelope.meta });
            return;
          }
        }
        setResult({ key: requestKey, items: envelope.data, meta: envelope.meta });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, error });
      });
    return () => controller.abort();
  }, [page, baseFilters, process, processMode, flat, requestKey, setParams]);

  const current = result?.key === requestKey ? result : null;
  const meta = current?.meta ?? null;
  const movedIds = useMemo(
    () => new Set(hideBookmarked && moved.key === requestKey ? moved.ids : []),
    [hideBookmarked, moved, requestKey],
  );
  const onBookmarkedOn = useCallback(
    (card: CardData) => {
      setTopChange((prev) => ({
        hidden: prev.hidden.includes(card.oppId) ? prev.hidden : [...prev.hidden, card.oppId],
        tick: prev.tick + 1,
      }));
      if (!hideBookmarked) return;
      setMoved((prev) => ({
        key: requestKey,
        ids: [...(prev.key === requestKey ? prev.ids : []), card.oppId],
      }));
      setMovedNoticeKey(filterKey);
    },
    [hideBookmarked, requestKey, filterKey],
  );
  // [관심]을 풀면(관심 기업 함께 보기에서) 그 회사가 다시 후보이므로 맨 위 칸을 다시 읽는다(#1036).
  const onBookmarkedOff = useCallback((card: CardData) => {
    setTopChange((prev) => ({
      hidden: prev.hidden.filter((id) => id !== card.oppId),
      tick: prev.tick + 1,
    }));
  }, []);

  // 묶음 보기(#383): 공정 선택란이 있는 평소 목록에서 공정을 고르지 않았고 공정 선택지가 왔을 때. 전체 보기(#516)면 묶지 않는다.
  const grouped = processMode && !process && !flat && (meta?.processCounts ?? []).length > 0;
  // 회사가 1곳 이상인 공정만 묶음으로 부른다(선택지 곳 수는 지역·산업과 상관없는 전체 건수라, 조건을 걸면 0곳이 될 수 있다).
  const groupCodes = useMemo(
    () =>
      grouped
        ? (meta?.processCounts ?? [])
            .filter((item) => item.count > 0)
            .map((item) => item.processCode)
        : [],
    [grouped, meta],
  );
  const groups = useProcessGroups(groupCodes, baseFilters, reload);

  // 띠(가상 데이터·거산 확인 전·갱신 시각)는 목록 응답의 meta를 따른다.
  useEffect(() => {
    if (!meta) return undefined;
    setBannerMeta(meta);
    return () => setBannerMeta(null);
  }, [meta, setBannerMeta]);

  const retry = useCallback(() => setReload((n) => n + 1), []);

  // 후보 수집 진행만 조용히 다시 읽는다(목록을 비우거나 깜박이지 않는다). 읽지 못하면 이전 표시를 그대로 둔다.
  const ingestOptions = useIngestOptions();
  const refreshIngest = useCallback(async (signal?: AbortSignal) => {
    try {
      const envelope = await getOpportunities(1, 1, signal, {});
      const latest = envelope.meta.latestIngest ?? null;
      if (!signal?.aborted) {
        setMenu((prev) => (prev ? { ...prev, latestIngest: latest } : prev));
      }
      return latest;
    } catch {
      return undefined;
    }
  }, []);
  const ingestRunning = menu?.latestIngest?.status === 'RUNNING';
  useEffect(() => {
    if (!ingestRunning) return undefined;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      void refreshIngest(controller.signal).then((latest) => {
        // 끝났으면(또는 실패했으면) 새로 들어온 회사가 보이도록 목록을 한 번 다시 불러온다.
        if (latest && latest.status !== 'RUNNING' && !controller.signal.aborted) {
          setReload((n) => n + 1);
        }
      });
    }, INGEST_POLL_MS);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [ingestRunning, refreshIngest]);

  const update = useCallback(
    (changes: Record<string, string | null>) => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        // 보기·조건을 바꾸면 검색에서 나온다(검색은 조건과 섞지 않고 전체 후보에서만 한다).
        next.delete('q');
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      });
    },
    [setParams],
  );

  // 검색: 주소에 `q=검색어`를 더한다. 지금 보기·조건을 정하는 값(view·bookmarked·sort 등)은 주소에 그대로 둔다(#719).
  // 검색 중에는 그 값들을 읽지 않으므로 서버에는 여전히 검색어만 간다. 돌아갈 주소는 검색하기 직전 것을 기억하고,
  // 검색 중에 다른 이름으로 다시 검색하면 처음 검색하기 전의 주소를 그대로 넘긴다.
  const search = useCallback(
    (text: string) => {
      if (text === q) return;
      const back = searching ? searchReturn : location.search;
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('q', text);
          return next;
        },
        back === null ? undefined : { state: { [SEARCH_RETURN_KEY]: back } },
      );
    },
    [q, searching, searchReturn, location.search, setParams],
  );

  // [검색 지우기]: 검색하기 직전의 주소로 돌아간다. 모르면 지금 주소에서 검색어만 뺀다.
  const clearSearch = useCallback(() => {
    const next = new URLSearchParams(searchReturn ?? location.search);
    next.delete('q');
    setParams(next);
  }, [searchReturn, location.search, setParams]);

  const processNames = useMemo(
    () =>
      Object.fromEntries(
        (menu?.processCounts ?? []).map((item) => [item.processCode, item.processName]),
      ),
    [menu],
  );

  // 방금 관심 기업으로 옮긴 카드는 빼고, 곳 수·묶음별 곳 수도 그만큼 줄여 보인다(#675).
  const shown = withoutMoved(
    current?.items ?? [],
    meta?.total ?? current?.items?.length ?? 0,
    meta?.bucketCounts,
    movedIds,
  );
  const items = shown.items;
  // 묶음 보기는 첫 응답의 카드를 쓰지 않으므로(공정마다 따로 부른다), 맨 위 곳 수는 옮긴 회사 수만큼 줄인다.
  const total = grouped ? Math.max(0, (meta?.total ?? 0) - movedIds.size) : shown.total;
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = from + items.length - 1;
  const notEvaluated = meta?.notEvaluatedCount ?? 0;

  // 묶음 보기에서 모든 묶음이 0곳이면(또는 회사가 있는 공정이 없으면) 비어 있음으로 본다. 실패한 묶음이 있으면 그 자리를 보인다.
  const groupsAllEmpty =
    grouped &&
    groupCodes.every((code) => {
      const group = groups.resultFor(code);
      return group?.items !== undefined && group.items.every((card) => movedIds.has(card.oppId));
    });

  let state: 'loading' | 'error' | 'empty' | 'ready' = 'ready';
  if (!current) state = 'loading';
  else if (current.error) state = 'error';
  else if (grouped ? groupsAllEmpty : items.length === 0) state = 'empty';

  // 고른 공정에 회사가 한 곳도 없으면(전체 건수 0) 다른 조건과 상관없이 그 안내를 먼저 보인다.
  const processIsEmpty =
    processMode &&
    (meta?.processCounts ?? []).some((item) => item.processCode === process && item.count === 0);
  // 묶음 보기에서 회사가 있는 공정은 있는데 조건(지역·산업) 때문에 모든 묶음이 0곳이면 조건을 바꿔 보라는 문구다.
  const groupsFiltered = grouped && groupCodes.length > 0;
  // 관심 기업 보기에서 공정을 골라 0곳이면 "관심 기업 없음"이 아니라 조건을 바꿔 보라는 문구다(#516).
  // 제외한 회사 보기도 같다(#536).
  const bookmarkedByProcess = (bookmarked || excluded) && process !== null;
  // 목록 머리 "관심 기업 ○곳"(#675): 서버가 센 수에 방금 옮긴 회사를 더한다.
  const bookmarkedCount =
    typeof menu?.bookmarkedCount === 'number' ? menu.bookmarkedCount + movedIds.size : null;
  // 평소 목록은 관심 기업을 빼고 보이므로(#675), 모두 관심으로 옮겨 비었으면 "후보 없음"이 아니라
  // 빠진 수와 스위치를 알린다(#787). 시연 DB는 18곳이 모두 관심 기업이라 첫 목록이 이렇게 빈다.
  const allMovedToBookmarks = hideBookmarked && bookmarkedCount !== null && bookmarkedCount > 0;
  const emptyText = searching
    ? listSearch.empty
    : processIsEmpty
      ? listFilters.processEmpty
      : region || industry || maxDistanceKm !== null || groupsFiltered || bookmarkedByProcess
        ? listFilters.filteredEmpty
        : stage || filter || opinion
          ? listFilters.noMatch
          : bookmarked
            ? bookmarkList.empty
            : excluded
              ? excludedList.empty
              : allMovedToBookmarks
                ? bookmarkList.emptyAllBookmarked(bookmarkedCount)
                : states.listEmpty;
  const latestIngest = menu?.latestIngest ?? null;
  // 묶음 머리에 끼우는 고른 조건 이름(지역·산업). 값이 곧 화면 이름이다.
  const groupConditions = [region, industry].filter((value): value is string => Boolean(value));
  // "이 공정만 보기" 링크: 그 묶음을 부른 조건 그대로 공정 하나를 고른 보기로 간다.
  const onlyProcessHref = (code: string) => {
    const next = new URLSearchParams();
    next.set('process', code);
    if (region) next.set('region', region);
    if (industry) next.set('industry', industry);
    if (sort !== 'rank') next.set('sort', sort);
    if (maxDistanceKm !== null) next.set('maxDistanceKm', String(maxDistanceKm));
    if (withBookmarked) next.set('withBookmarked', 'true');
    return `${location.pathname}?${next.toString()}`;
  };
  const bookmarkedHref = BOOKMARKS_PATH;
  const showDiscovery =
    view === 'all' &&
    !bookmarked &&
    staffKey !== VIEWER_KEY &&
    Boolean(ingestOptions || latestIngest);
  // 새 후보 발굴 창(#972): 목록 머리 [새 후보 발굴]로 열거나, 주소에 `newCandidates=1`이 있으면(왼쪽 메뉴
  // [＋ 새 후보 발굴]) 저절로 열린다. 보기 전용 계정이거나 선택지를 아직 못 받았으면 열리지 않는다.
  const discoveryRequested = params.get(NEW_CANDIDATES_PARAM) === '1';
  const discoveryShown = showDiscovery && (discoveryOpen || discoveryRequested);
  // 닫으면 주소에서 `newCandidates`만 지운다. 다른 조건과 검색하기 직전 주소(주소 기록)는 그대로 둔다.
  const closeDiscovery = () => {
    setDiscoveryOpen(false);
    if (params.has(NEW_CANDIDATES_PARAM)) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete(NEW_CANDIDATES_PARAM);
          return next;
        },
        { replace: true, state: location.state },
      );
    }
  };

  return (
    <>
      {view === 'all' ? (
        <header className="prospect-page-heading">
          <Typography.Title level={1} style={{ fontSize: typography.fontSizeH1, margin: 0 }}>
            {frame.pageTitleList}
          </Typography.Title>
          {showDiscovery ? (
            <Button
              type="primary"
              aria-haspopup="dialog"
              aria-expanded={discoveryShown}
              onClick={() => setDiscoveryOpen(true)}
              data-testid="ingest-panel-toggle"
            >
              {listSimple.ingestPanelButton}
            </Button>
          ) : null}
        </header>
      ) : null}
      {/* #1027: 먼저 볼 후보 3곳(추천 순 맨 위). 아래에서 고른 공정·지역·정렬과 상관없이 같은 3곳이고, 스스로
          불러오며 못 읽거나 후보가 없으면 이 칸만 숨는다. 관심 기업 화면에는 두지 않는다.
          #1036(PM 결정 2026-11-30): 검색 중 · 제외한 회사 보기에서는 그리지 않고(찾는 회사를 보는 중이다),
          [관심]을 누른 회사는 바로 뺀다. */}
      {showTop ? <TopCandidates hiddenIds={topChange.hidden} refreshKey={topChange.tick} /> : null}
      {/* #972: 조건 칸과 표 줄을 흰 칸 하나에 담는다(시안 Candidates · Bookmarks). */}
      <section
        data-testid="list-panel"
        style={{
          background: listTheme.panelBg,
          border: `1px solid ${listTheme.panelBorder}`,
          borderRadius: listTheme.panelRadius,
          padding: listTheme.panelPadding,
        }}
      >
        {/* #981: 관심에 담고 의견을 안 고른 회사가 있으면 알린다("의견 전"만 보는 중에는 띠를 숨긴다). */}
        {bookmarked && filter !== NO_OPINION_FILTER ? (
          <NoOpinionStrip
            filters={baseFilters}
            reloadKey={`${requestKey}:${opinionSaved}`}
            onShowOnly={() => update({ filter: NO_OPINION_FILTER, opinion: null })}
          />
        ) : null}
        <ListViewBar
          bookmarked={bookmarked}
          excluded={excluded}
          opinion={opinion}
          filter={filter}
          // 제외한 회사 보기(#536)도 "전체"에서 시작한다. 관심 기업 보기의 의견 거르기는 같이 뺀다.
          onExcluded={(on) =>
            update(
              on
                ? { excluded: 'true', bookmarked: null, opinion: null, process: null }
                : { excluded: null },
            )
          }
          onOpinion={(value) => update({ opinion: value })}
          onClearFilter={() => update({ filter: null })}
          // #798: 평소 목록에서는 [제외한 회사 보기]를 [조건 더 보기] 안으로 옮긴다.
          showExcludedButton={!processMode}
        />
        {/* 검색 칸은 서버 응답 전에도(불러오지 못했을 때도) 쓸 수 있게 머리를 항상 그린다. 선택지는 응답이 오면 채워진다. */}
        <ListFilterBar
          processCounts={menu?.processCounts ?? []}
          // 관심 기업 보기에도 공정 선택란을 둔다(#516, PM 2026-11-09). 묶지 않으므로 맨 위는 "전체"다.
          showProcess={processMode || bookmarked || excluded}
          processGrouped={processMode && !flat}
          process={process}
          region={region}
          industry={industry}
          regionCounts={menu?.regionCounts ?? []}
          industryCounts={menu?.industryCounts ?? []}
          query={q}
          // 공정을 바꾸면 지역·산업은 전체로 돌린다(선택지 건수가 공정마다 달라서).
          // 선택란에서 고른 것은 바로 기억한다. "전체(공정별로 묶음)"를 골랐을 때 지난번 공정 기억이 되살아나
          // 그 공정으로 돌아가 버리지 않게 하려는 것이다(주소에 공정이 없으면 기억한 것으로 여는 규칙 때문).
          onProcess={(code) => {
            // 관심 기업 보기에서 고른 공정은 기억하지 않는다(평소 목록의 "마지막 선택"과 섞이지 않게).
            if (processMode) storeLastProcess(code ?? GROUPED_VIEW_CHOICE);
            // 공정을 고르면(또는 묶음 보기로 돌아가면) 전체 보기에서 나온다.
            update({ process: code, region: null, industry: null, view: null });
          }}
          onRegion={(value) => update({ region: value })}
          onIndustry={(value) => update({ industry: value })}
          onSearch={search}
          onClearSearch={clearSearch}
          sort={sort}
          // 추천 순은 주소에서 빼서 기본값으로 둔다(예전 주소·즐겨찾기가 그대로 열린다). 서버에는 세 묶음 순으로 달라고 한다(#610).
          onSort={(value) => update({ sort: value === 'rank' ? null : value })}
          distancePresets={distancePresets}
          maxDistanceKm={maxDistanceKm}
          onMaxDistance={(km) => update({ maxDistanceKm: km === null ? null : String(km) })}
          // 전체 보기(#516): 켜면 공정을 빼고 한 줄로, 끄면 묶음 보기로. 어느 쪽이든 마지막 선택으로 기억한다.
          showFlat={processMode}
          flat={flat}
          onFlat={(on) => {
            storeLastProcess(on ? FLAT_VIEW_CHOICE : GROUPED_VIEW_CHOICE);
            update(on ? { view: 'all', process: null } : { view: null });
          }}
          // #798(PM 지시 2026-11-16): 자주 안 쓰는 보기 조건은 [조건 더 보기] 안에 둔다.
          moreExtra={
            processMode ? (
              <>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Switch
                    size="small"
                    checked={withBookmarked}
                    onChange={(on) => update({ withBookmarked: on ? 'true' : null })}
                    data-testid="list-with-bookmarked"
                  />
                  <span>{bookmarkList.withBookmarked}</span>
                </label>
                <Button
                  onClick={() =>
                    update({ excluded: 'true', bookmarked: null, opinion: null, process: null })
                  }
                  data-testid="list-excluded-on"
                >
                  {excludedList.showOnly}
                </Button>
              </>
            ) : undefined
          }
          moreExtraActive={processMode && withBookmarked ? 1 : 0}
        />
        {processMode ? (
          // 평소 목록 머리(#675): 관심으로 고른 회사는 빠져 있다. 몇 곳인지와 함께 보는 스위치를 보인다.
          <div
            data-testid="list-bookmarked-line"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 16,
              marginBottom: spacing.cardGap,
              fontSize: typography.fontSizeSecondary,
            }}
          >
            {bookmarkedCount !== null && bookmarkedCount > 0 ? (
              <Link to={bookmarkedHref} data-testid="list-bookmarked-count-link">
                {bookmarkList.countLink(bookmarkedCount)}
              </Link>
            ) : null}
            {movedNoticeKey === filterKey ? (
              <span role="status" data-testid="list-moved-notice">
                {bookmarkList.moved} ·{' '}
                <Link
                  to={`${bookmarkedHref}?filter=${NO_OPINION_FILTER}`}
                  data-testid="list-moved-link"
                >
                  {bookmarkList.movedLink}
                </Link>
              </span>
            ) : null}
          </div>
        ) : null}
        {showDiscovery && latestIngest && ingestRunning && !discoveryShown ? (
          <IngestSummary ingest={latestIngest} />
        ) : null}
        {showDiscovery ? (
          // #972 시안 FindModal: 오른쪽에서 나오던 칸을 가운데 뜨는 창으로 옮겼다. 안의 내용·순서는 그대로다.
          <Modal
            title={
              <span style={{ fontSize: typography.fontSizeCardTitle, fontWeight: 700 }}>
                {listSimple.ingestPanelTitle}
              </span>
            }
            open={discoveryShown}
            onCancel={closeDiscovery}
            footer={null}
            width={560}
            rootClassName="prospect-discovery"
          >
            <div data-testid="ingest-panel">
              {/* #948 진행 중인 회사는 이름으로 찾아 바로 관심 기업으로 넣는다(AI 고르기 없음). */}
              <CompanyAddBox onAdded={retry} />
              {ingestOptions ? (
                <IngestForm
                  options={ingestOptions}
                  running={ingestRunning}
                  onStarted={() => void refreshIngest()}
                />
              ) : null}
              {latestIngest ? (
                <details className="prospect-history" open={ingestRunning || undefined}>
                  <summary>{listSimple.ingestHistory}</summary>
                  <IngestSummary ingest={latestIngest} inline />
                </details>
              ) : null}
            </div>
          </Modal>
        ) : null}
        <FiveStates
          state={state}
          emptyText={emptyText}
          errorTitle={states.listError}
          error={current?.error}
          onRetry={retry}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: spacing.cardGap,
            }}
          >
            <p
              data-testid="list-total"
              style={{
                color: colors.textSecondary,
                margin: 0,
                fontSize: typography.fontSizeSecondary,
              }}
            >
              {grouped
                ? `${pagination.totalLine(total)} · ${listFilters.groupedNote}`
                : flat
                  ? `${pagination.totalLine(total)} · ${listFilters.flatNote}`
                  : pagination.totalLine(total)}
            </p>
            {/* 엑셀 내려받기(#217): 목록을 부른 조건 그대로 보낸다. 쪽 번호는 보내지 않아 전체가 담긴다.
              설정(export.xlsxEnabled)이 켜져 있을 때만 보인다. 꺼져 있거나 설정을 아직 못 읽었으면 숨긴다. */}
            {config?.export?.xlsxEnabled === true ? <ExportButton filters={baseFilters} /> : null}
          </div>
          {grouped ? (
            // 묶음 보기(#383): 공정마다 묶음 하나. 묶음 안 번호는 그 공정 안 순위다. 0곳인 묶음은 보이지 않는다.
            <div data-testid="process-groups" style={{ display: 'grid', gap: spacing.sectionGap }}>
              {groupCodes.map((code) => {
                const group = groups.resultFor(code);
                const groupShown = withoutMoved(
                  group?.items ?? [],
                  group?.meta?.total ?? group?.items?.length ?? 0,
                  group?.meta?.bucketCounts,
                  movedIds,
                );
                const groupItems = groupShown.items;
                if (group?.items !== undefined && groupItems.length === 0) return null;
                const groupTotal = groupShown.total;
                // 한 공정은 50곳까지만 실린다. 덜 실렸으면 묶음 제목의 곳 수(공정 전체)와 카드 수가 달라
                // 몇 곳만 보이는지와 안 보인 묶음을 알린다(#719).
                const groupTruncated = groupTotal > groupItems.length;
                const groupRest =
                  groupTruncated && sort === 'rank'
                    ? bucketRest(groupItems, groupShown.bucketCounts).map((rest) =>
                        contactBuckets.title(rest.bucket, rest.count),
                      )
                    : [];
                return (
                  <section
                    key={code}
                    data-testid={`process-group-${code}`}
                    aria-label={processNames[code] ?? code}
                  >
                    <FiveStates
                      state={!group ? 'loading' : group.error ? 'error' : 'ready'}
                      errorTitle={states.listError}
                      error={group?.error}
                      onRetry={() => groups.retry(code)}
                      skeletonCount={1}
                      data-testid={`process-group-${code}-states`}
                    >
                      <h2
                        data-testid="process-group-title"
                        style={{
                          margin: `0 0 ${spacing.cardGap}px`,
                          fontSize: typography.fontSizeCardTitle,
                        }}
                      >
                        {listFilters.groupTitle(
                          processNames[code] ?? code,
                          groupConditions,
                          groupTotal,
                        )}
                      </h2>
                      <BucketedCards
                        items={groupItems}
                        bucketCounts={groupShown.bucketCounts}
                        showBuckets={sort === 'rank'}
                        truncated={groupTruncated}
                        columnHead={<ListColumnHead />}
                        renderCard={(card) => (
                          <OpportunityCard
                            card={card}
                            classificationOverrides={config?.classificationLabels}
                            processNames={processNames}
                            showRank
                            onBookmarkedOn={onBookmarkedOn}
                            onBookmarkedOff={onBookmarkedOff}
                          />
                        )}
                      />
                      {groupTruncated ? (
                        <p
                          data-testid="process-group-truncated"
                          style={{
                            marginTop: spacing.cardGap,
                            marginBottom: 0,
                            color: colors.textSecondary,
                            fontSize: typography.fontSizeSecondary,
                          }}
                        >
                          {listFilters.groupTruncated(groupTotal, groupItems.length, groupRest)}
                          {' — '}
                          <Link to={onlyProcessHref(code)} data-testid="process-group-more">
                            {listFilters.onlyThisProcess}
                          </Link>
                        </p>
                      ) : null}
                    </FiveStates>
                  </section>
                );
              })}
            </div>
          ) : (
            <BucketedCards
              items={items}
              bucketCounts={shown.bucketCounts}
              showBuckets={sort === 'rank'}
              // #972: 관심 기업 보기는 열 머리가 없고, 그 밖에는 열 머리가 있다(#981). 줄 모양은 둘이 같다(#1003).
              columnHead={bookmarked ? undefined : <ListColumnHead />}
              renderCard={(card) => (
                <OpportunityCard
                  layout={bookmarked ? 'bookmark' : 'table'}
                  card={card}
                  classificationOverrides={config?.classificationLabels}
                  processNames={processNames}
                  // 전체 보기(#516)는 공정이 섞이므로 순위 번호를 숨긴다(PM 결정 2026-11-06과 같은 규칙).
                  showRank={processMode && !flat}
                  onBookmarkedOn={onBookmarkedOn}
                  onBookmarkedOff={onBookmarkedOff}
                  onOpinionSaved={onOpinionSaved}
                />
              )}
            />
          )}
          {notEvaluated > 0 ? (
            <p data-testid="list-not-evaluated" style={{ color: colors.textSecondary }}>
              {states.notEvaluatedCount(notEvaluated)}
            </p>
          ) : null}
          {!grouped && total > 1 ? (
            <div
              data-testid="list-pagination"
              style={{
                marginTop: spacing.sectionGap,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span
                aria-live="polite"
                data-testid="list-range-text"
                style={{ color: colors.textSecondary, fontSize: typography.fontSizeSecondary }}
              >
                {pagination.total(from, to, total)} · {pagination.perPage}
              </span>
              {total > PAGE_SIZE ? (
                <Pagination
                  current={page}
                  pageSize={PAGE_SIZE}
                  total={total}
                  showSizeChanger={false}
                  onChange={(next) => setPageState({ key: filterKey, page: next })}
                />
              ) : null}
            </div>
          ) : null}
        </FiveStates>
      </section>
    </>
  );
}
