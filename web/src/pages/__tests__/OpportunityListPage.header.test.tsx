// 추천 목록 머리(#361, 2026-11-06 PM 결정): 공정 선택란(9종·0곳 포함) /
// 공정을 고르기 전에는 공정별 묶음으로 보이고 마지막 선택(공정 하나·묶음 보기)을 기억한다(#368 → #383, 2026-11-07 PM 결정) /
// 회사 이름 검색(전체 후보에서, 검색어만 보냄, [검색 지우기]로 직전 주소 복귀) / 정렬("가까운 순"은 준비 중).
// 서버 호출(getOpportunities)은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import OpportunityListPage from '../OpportunityListPage';
import { getOpportunities } from '../../api/client';
import type { ConfigUi, Envelope, OpportunityCard } from '../../api/types';
import { FrameContext } from '../../components/frame/FrameContext';
import {
  FLAT_VIEW_CHOICE,
  GROUPED_VIEW_CHOICE,
  LAST_PROCESS_STORAGE_KEY,
} from '../../components/list/lastProcess';
import { GROUP_PAGE_SIZE } from '../../components/list/useProcessGroups';
import { bookmarkList, listFilters, listSearch, states } from '../../labels/ko';
import listFixture from '../../test/fixtures/opportunities-apjeong.json';
import { listCallsOf } from '../../test/listRequests';

// 맨 위 "먼저 볼 후보"(#1027)는 목록과 따로 같은 요청 함수로 한 번 더 불러온다. 이 파일은 목록 요청의 횟수·순서를 보므로
// 그 칸은 비워 두고, 그 칸이 이 화면에 놓이는 것은 OpportunityListPage.top.test.tsx에서 진짜 부품으로 따로 본다.
vi.mock('../../components/list/TopCandidates', () => ({ default: () => null }));
vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  getOpportunities: vi.fn(),
}));

const mockedGet = vi.mocked(getOpportunities);
const apjeong = listFixture.data[0] as unknown as OpportunityCard;

function reply(items: OpportunityCard[], meta = {}): Envelope<OpportunityCard[]> {
  return { data: items, meta: { total: items.length, ...meta } };
}

/** 조건이 하나도 없을 때 getOpportunities의 네 번째 인자. */
const NO_FILTERS = {
  process: null,
  region: null,
  industry: null,
  stage: null,
  filter: null,
  q: null,
  // 추천 순은 근거 상태 묶음 순(#610·#675)으로 달라고 한다.
  sort: 'contact',
};

/** 평소 목록(공정 하나·공정별 묶음·전체 보기)이 보내는 조건: 관심으로 고른 회사는 빼 달라고 한다(#675). */
const HOME_FILTERS = { ...NO_FILTERS, hideBookmarked: 'true' };

/** 거산 공정 9종(서버가 주는 순서). 앞의 두 공정에만 회사가 있다. */
const NINE = [
  { processCode: 'ZINC_PLATING', processName: '아연도금(전기아연도금)', count: 9 },
  { processCode: 'ANODIZING', processName: '아노다이징(양극산화피막)', count: 10 },
  { processCode: 'BLACK_OXIDE', processName: '알카리 흑착(흑색산화피막)', count: 0 },
  { processCode: 'ELECTROLESS_NICKEL', processName: '무전해 니켈', count: 0 },
  { processCode: 'CHROME_PLATING', processName: '크롬 도금', count: 0 },
  { processCode: 'ELECTROPOLISHING', processName: '전해연마', count: 0 },
  { processCode: 'PHOSPHATE_COATING', processName: '인산염 피막', count: 0 },
  { processCode: 'CHROMATE', processName: '크로메이트(화성피막)', count: 0 },
  { processCode: 'PASSIVATION', processName: '부동태(부동태 처리)', count: 0 },
];

const MENU = {
  processCounts: NINE,
  regionCounts: [
    { region: '천안 인근', count: 8 },
    { region: '아산시', count: 3 },
  ],
  industryCounts: [{ industry: '자동차 부품', count: 2 }],
};

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderPage(initial = '/opportunities', config: ConfigUi | null = null) {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <FrameContext.Provider
        value={{
          config,
          staffKey: 'park-lee',
          setStaffKey: () => {},
          canRecord: true,
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <OpportunityListPage />
        <LocationProbe />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

// 관심 기업 보기는 목록 요청 말고 "의견 전" 띠가 곳 수를 읽는 요청을 하나 더 보낸다(#981).
// 이 파일이 보는 것은 "목록을 어떤 조건으로 불렀나"이므로 목록 요청만 골라 본다.
const listCalls = () => listCallsOf(mockedGet.mock.calls);
const lastFilters = () => listCalls().at(-1)?.[3];
const locationText = () => screen.getByTestId('location').textContent ?? '';
/** 지금 주소의 조건을 이름-값으로 읽는다(한글이 %로 바뀐 주소도 같은 값으로 견주려고). */
const locationParams = () =>
  Object.fromEntries(new URLSearchParams(locationText().split('?')[1] ?? ''));

async function searchFor(user: ReturnType<typeof userEvent.setup>, text: string) {
  const input = screen.getByTestId('list-search-input');
  await user.clear(input);
  await user.type(input, text);
  await user.click(screen.getByTestId('list-search-button'));
}

describe('OpportunityListPage 목록 머리 (#361)', () => {
  beforeEach(() => {
    // 지난번에 본 공정 기억(#368)이 검사 사이에 넘어가지 않게 지운다.
    window.localStorage.clear();
    mockedGet.mockReset();
  });

  describe('공정 선택란', () => {
    it('맨 위 "전체(공정별로 묶음)" 아래에 거산 공정 9종이 모두 보이고 0곳인 공정도 보인다', async () => {
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ZINC_PLATING');
      await screen.findByTestId('opportunity-card');
      const select = screen.getByTestId('list-process-select') as HTMLSelectElement;
      expect(
        within(select)
          .getAllByRole('option')
          .map((option) => option.textContent),
      ).toEqual([
        '전체(공정별로 묶음)',
        '아연도금(전기아연도금) 9',
        '아노다이징(양극산화피막) 10',
        '알카리 흑착(흑색산화피막) 0',
        '무전해 니켈 0',
        '크롬 도금 0',
        '전해연마 0',
        '인산염 피막 0',
        '크로메이트(화성피막) 0',
        '부동태(부동태 처리) 0',
      ]);
      expect(
        within(select).queryByRole('option', { name: listFilters.all }),
      ).not.toBeInTheDocument();
      expect(select.value).toBe('ZINC_PLATING');
      // 공정·지역·산업 선택란이 같은 머리 안에 함께 있다.
      const bar = screen.getByTestId('list-filter-bar');
      expect(within(bar).getByTestId('list-region-select')).toBeInTheDocument();
      expect(within(bar).getByTestId('list-industry-select')).toBeInTheDocument();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('0곳인 공정을 고르면 그 공정으로 불러오고 빈 목록과 안내 문장이 보인다', async () => {
      const user = userEvent.setup();
      mockedGet.mockImplementation((_page, _size, _signal, filters) =>
        Promise.resolve(
          filters?.process === 'CHROME_PLATING'
            ? reply([], { ...MENU, regionCounts: [], industryCounts: [], total: 0 })
            : reply([apjeong], MENU),
        ),
      );
      renderPage('/opportunities?process=ZINC_PLATING&region=아산시');
      await screen.findByTestId('opportunity-card');
      await user.selectOptions(screen.getByTestId('list-process-select'), 'CHROME_PLATING');
      expect(
        await screen.findByText(
          '이 공정의 후보가 아직 없습니다. 후보 찾기로 회사를 찾으면 여기에 나타납니다',
        ),
      ).toBeInTheDocument();
      expect(lastFilters()).toEqual({ ...HOME_FILTERS, process: 'CHROME_PLATING' });
      expect(locationText()).toBe('/opportunities?process=CHROME_PLATING');
      expect(screen.queryByTestId('opportunity-card')).not.toBeInTheDocument();
      // 빈 공정에서도 선택란은 남아 다른 공정으로 바꿀 수 있다.
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe(
        'CHROME_PLATING',
      );
    });

    it('회사가 있는 공정에서 지역으로 걸러 0곳이면 0곳 공정 안내가 아니라 조건을 바꿔 보라는 문구다', async () => {
      mockedGet.mockResolvedValue(reply([], { ...MENU, total: 0 }));
      renderPage('/opportunities?process=ANODIZING&region=아산시');
      expect(await screen.findByText(listFilters.filteredEmpty)).toBeInTheDocument();
      expect(screen.queryByText(listFilters.processEmpty)).not.toBeInTheDocument();
    });

    it('공정·지역·산업을 바꾸면 맞는 조건을 서버에 보내고 주소에 남긴다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ZINC_PLATING');
      await screen.findByTestId('opportunity-card');
      await user.selectOptions(screen.getByTestId('list-region-select'), '아산시');
      await waitFor(() =>
        expect(lastFilters()).toEqual({
          ...HOME_FILTERS,
          process: 'ZINC_PLATING',
          region: '아산시',
        }),
      );
      await user.selectOptions(screen.getByTestId('list-industry-select'), '자동차 부품');
      await waitFor(() =>
        expect(lastFilters()).toEqual({
          ...HOME_FILTERS,
          process: 'ZINC_PLATING',
          region: '아산시',
          industry: '자동차 부품',
        }),
      );
      expect(locationParams()).toEqual({
        process: 'ZINC_PLATING',
        region: '아산시',
        industry: '자동차 부품',
      });
      await user.selectOptions(screen.getByTestId('list-process-select'), 'ANODIZING');
      await waitFor(() => expect(lastFilters()).toEqual({ ...HOME_FILTERS, process: 'ANODIZING' }));
      expect(locationParams()).toEqual({ process: 'ANODIZING' });
    });
  });

  // 처음 열 때의 규칙(#368 → #383, 2026-11-07 PM 결정): 프로그램이 공정을 대신 고르지 않고,
  // 공정을 고르기 전에는 공정별 묶음으로 보이며, 마지막 선택(공정 하나 또는 묶음 보기)을 브라우저에 기억한다.
  // #368이 정한 "공정을 고르세요"·빈 안내·지역·산업 숨김 검사는 PM이 규칙을 바꿔 이 묶음 보기 검사로 바꿨다.
  describe('공정을 고르기 전 — 공정별 묶음 보기 (#383)', () => {
    const remembered = () => window.localStorage.getItem(LAST_PROCESS_STORAGE_KEY);
    const cards = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        ...apjeong,
        oppId: `${prefix}-${i + 1}`,
        rank: i + 1,
      }));
    /** 공정마다 다른 회사를 주는 가짜 서버. 공정 없는 첫 요청은 선택지·전체 곳 수만 쓴다. */
    const serveGroups = (
      byProcess: Record<string, OpportunityCard[] | Error>,
      total = 19,
      menu: Record<string, unknown> = MENU,
    ) =>
      mockedGet.mockImplementation((_page, _size, _signal, filters) => {
        const code = filters?.process;
        if (!code) return Promise.resolve(reply([apjeong], { ...menu, total }));
        const group = byProcess[code] ?? [];
        if (group instanceof Error) return Promise.reject(group);
        return Promise.resolve(reply(group, { ...menu, total: group.length }));
      });
    const groupCalls = () => mockedGet.mock.calls.map((call) => call[3]?.process ?? null);
    const groupTitles = () =>
      screen.getAllByTestId('process-group-title').map((title) => title.textContent);

    it('기억 없이 처음 열면 "전체(공정별로 묶음)"가 골라져 있고, 회사가 있는 공정마다 따로 불러 묶음으로 보인다', async () => {
      serveGroups({ ZINC_PLATING: cards('zinc', 2), ANODIZING: cards('ano', 3) });
      renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      // 첫 요청은 조건 없이(선택지·곳 수), 그다음 회사가 1곳 이상인 공정만 1쪽·50곳으로 따로 부른다. 0곳 공정은 부르지 않는다.
      expect(mockedGet).toHaveBeenCalledTimes(3);
      expect(mockedGet.mock.calls[0][3]).toEqual(HOME_FILTERS);
      expect(groupCalls()).toEqual([null, 'ZINC_PLATING', 'ANODIZING']);
      expect(mockedGet.mock.calls[1]).toEqual([
        1,
        GROUP_PAGE_SIZE,
        expect.any(AbortSignal),
        { ...HOME_FILTERS, process: 'ZINC_PLATING' },
      ]);
      expect(locationText()).toBe('/opportunities');
      // 묶음 머리는 "<공정 이름> · n곳", 묶음 안 번호는 그 공정 안 순위(1부터).
      expect(groupTitles()).toEqual([
        '아연도금(전기아연도금) · 2곳',
        '아노다이징(양극산화피막) · 3곳',
      ]);
      const zinc = screen.getByTestId('process-group-ZINC_PLATING');
      const ranks = within(zinc)
        .getAllByTestId('card-rank')
        .map((rank) => rank.textContent);
      expect(ranks).toEqual(['1', '2']);
      const ano = screen.getByTestId('process-group-ANODIZING');
      expect(within(ano).getAllByTestId('card-rank')[0]).toHaveTextContent('1');
      expect(screen.getAllByTestId('opportunity-card')).toHaveLength(5);
      expect(screen.queryByTestId('process-group-CHROME_PLATING')).not.toBeInTheDocument();
      // 전체 곳 수는 첫 요청의 회사 수(공정 중복 없음)이고, 쪽 넘김은 없다.
      expect(screen.getByTestId('list-total')).toHaveTextContent(
        '전체 19곳 · 공정별로 묶어 보는 중',
      );
      expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument();
      expect(screen.queryByTestId('process-group-more')).not.toBeInTheDocument();
      // 선택란: 맨 위 "전체(공정별로 묶음)"가 골라져 있고 지역·산업 선택란도 보인다.
      const select = screen.getByTestId('list-process-select') as HTMLSelectElement;
      expect(select.value).toBe('');
      const options = within(select).getAllByRole('option') as HTMLOptionElement[];
      expect(options).toHaveLength(10);
      expect(options[0]).toHaveTextContent(/^전체\(공정별로 묶음\)$/);
      expect(options[0]).not.toBeDisabled();
      expect(screen.queryByText('공정을 고르세요')).not.toBeInTheDocument();
      expect(
        screen.queryByText('공정을 고르면 그 공정의 후보가 나타납니다'),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId('list-region-select')).toBeInTheDocument();
      expect(screen.getByTestId('list-industry-select')).toBeInTheDocument();
      expect(screen.getByTestId('list-search-input')).toBeInTheDocument();
      expect(screen.getByTestId('list-sort')).toBeInTheDocument();
      // 묶음 보기를 봤다고 기억한다.
      expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
    });

    it('묶음 보기에서 지역·산업을 고르면 주소에 남고 모든 묶음 요청에 같은 조건이 들어가며, 묶음 머리에 조건 이름이 붙는다', async () => {
      const user = userEvent.setup();
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
      renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      mockedGet.mockClear();
      await user.selectOptions(screen.getByTestId('list-region-select'), '천안 인근');
      await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(3));
      expect(locationParams()).toEqual({ region: '천안 인근' });
      expect(mockedGet.mock.calls[0][3]).toEqual({ ...HOME_FILTERS, region: '천안 인근' });
      expect(mockedGet.mock.calls[1][3]).toEqual({
        ...HOME_FILTERS,
        process: 'ZINC_PLATING',
        region: '천안 인근',
      });
      expect(mockedGet.mock.calls[2][3]).toEqual({
        ...HOME_FILTERS,
        process: 'ANODIZING',
        region: '천안 인근',
      });
      await waitFor(() =>
        expect(groupTitles()).toEqual([
          '아연도금(전기아연도금) · 천안 인근 · 1곳',
          '아노다이징(양극산화피막) · 천안 인근 · 1곳',
        ]),
      );
      mockedGet.mockClear();
      await user.selectOptions(screen.getByTestId('list-industry-select'), '자동차 부품');
      await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(3));
      expect(locationParams()).toEqual({ region: '천안 인근', industry: '자동차 부품' });
      for (const call of mockedGet.mock.calls.slice(1)) {
        expect(call[3]).toMatchObject({ region: '천안 인근', industry: '자동차 부품' });
      }
      await waitFor(() =>
        expect(groupTitles()[0]).toBe('아연도금(전기아연도금) · 천안 인근 · 자동차 부품 · 1곳'),
      );
      // 묶음 보기여도 선택란은 여전히 "전체(공정별로 묶음)"다.
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe('');
    });

    it('한 회사가 두 공정에 걸리면 두 묶음에 모두 보인다(정상)', async () => {
      const both = { ...apjeong, oppId: 'both', rank: 1 };
      serveGroups({ ZINC_PLATING: [both], ANODIZING: [both] });
      renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      const names = screen
        .getAllByTestId('opportunity-card')
        .map((card) => within(card).getByRole('heading', { level: 2 }).textContent);
      expect(names).toHaveLength(2);
      expect(names[0]).toBe(names[1]);
      expect(
        within(screen.getByTestId('process-group-ZINC_PLATING')).getByTestId('card-rank'),
      ).toHaveTextContent('1');
      expect(
        within(screen.getByTestId('process-group-ANODIZING')).getByTestId('card-rank'),
      ).toHaveTextContent('1');
    });

    it('묶음 보기에서 결과가 0곳인 공정 묶음은 보이지 않는다(선택지 곳 수는 있어도 지역·산업 조건에 걸려 0곳일 때)', async () => {
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: [] });
      renderPage('/opportunities?region=아산시');
      await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(3));
      await waitFor(() => expect(groupTitles()).toEqual(['아연도금(전기아연도금) · 아산시 · 1곳']));
      expect(screen.queryByTestId('process-group-ANODIZING')).not.toBeInTheDocument();
      expect(screen.getByTestId('list-total')).toHaveTextContent(
        '전체 19곳 · 공정별로 묶어 보는 중',
      );
    });

    it('모든 묶음이 0곳이면 조건을 바꿔 보라는 빈 안내만 보인다', async () => {
      serveGroups({ ZINC_PLATING: [], ANODIZING: [] });
      renderPage('/opportunities?region=아산시');
      expect(await screen.findByText(listFilters.filteredEmpty)).toBeInTheDocument();
      expect(screen.queryByTestId('process-group-title')).not.toBeInTheDocument();
      expect(screen.queryByTestId('list-total')).not.toBeInTheDocument();
      expect(screen.queryByText(listFilters.processEmpty)).not.toBeInTheDocument();
      // 선택란은 남아 조건을 바꿀 수 있다.
      expect((screen.getByTestId('list-region-select') as HTMLSelectElement).value).toBe('아산시');
    });

    it('회사가 있는 공정이 하나도 없어도 공정을 대신 고르지 않고, 묶음 요청 없이 빈 안내만 보인다', async () => {
      const allEmpty = NINE.map((item) => ({ ...item, count: 0 }));
      mockedGet.mockResolvedValue(reply([], { processCounts: allEmpty, total: 0 }));
      renderPage();
      expect(await screen.findByText(states.listEmpty)).toBeInTheDocument();
      expect(screen.queryByText(listFilters.processEmpty)).not.toBeInTheDocument();
      expect(mockedGet).toHaveBeenCalledTimes(1);
      expect(locationText()).toBe('/opportunities');
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe('');
    });

    it('Given 회사를 모두 관심 기업으로 옮겨 평소 목록이 빔 / When 목록을 연다 / Then "후보 없음" 대신 빠진 수와 스위치를 알린다 (#787)', async () => {
      const allEmpty = NINE.map((item) => ({ ...item, count: 0 }));
      mockedGet.mockResolvedValue(
        reply([], { processCounts: allEmpty, total: 0, bookmarkedCount: 18 }),
      );
      renderPage();
      expect(await screen.findByText(bookmarkList.emptyAllBookmarked(18))).toBeInTheDocument();
      expect(screen.queryByText(states.listEmpty)).not.toBeInTheDocument();
      expect(bookmarkList.emptyAllBookmarked(18)).toBe(
        '관심 기업으로 옮긴 18곳은 이 목록에서 빠져 있습니다. 위의 [관심 기업도 함께 보기]를 켜면 함께 보입니다.',
      );
    });

    it('Given 관심 기업도 함께 보기를 켬 / When 그래도 빈 목록 / Then 관심 기업 안내가 아니라 원래 빈 안내다 (#787)', async () => {
      const allEmpty = NINE.map((item) => ({ ...item, count: 0 }));
      mockedGet.mockResolvedValue(
        reply([], { processCounts: allEmpty, total: 0, bookmarkedCount: 18 }),
      );
      renderPage('/opportunities?withBookmarked=true');
      expect(await screen.findByText(states.listEmpty)).toBeInTheDocument();
      expect(screen.queryByText(bookmarkList.emptyAllBookmarked(18))).not.toBeInTheDocument();
    });

    it('Given 관심 기업이 0곳 / When 빈 목록 / Then 원래 빈 안내다 (#787)', async () => {
      const allEmpty = NINE.map((item) => ({ ...item, count: 0 }));
      mockedGet.mockResolvedValue(
        reply([], { processCounts: allEmpty, total: 0, bookmarkedCount: 0 }),
      );
      renderPage();
      expect(await screen.findByText(states.listEmpty)).toBeInTheDocument();
    });

    it('묶음 요청 하나가 실패하면 그 묶음 자리에만 실패 안내와 [다시 시도]가 보이고, 나머지 묶음은 보인다', async () => {
      const user = userEvent.setup();
      serveGroups({ ZINC_PLATING: new Error('network'), ANODIZING: cards('ano', 2) });
      renderPage();
      await waitFor(() => expect(groupTitles()).toEqual(['아노다이징(양극산화피막) · 2곳']));
      const zinc = screen.getByTestId('process-group-ZINC_PLATING');
      expect(within(zinc).getByRole('alert')).toHaveTextContent(states.listError);
      expect(within(screen.getByTestId('process-group-ANODIZING')).queryByRole('alert')).toBeNull();
      // 목록 전체의 실패 안내가 아니라 그 묶음 안의 안내다.
      expect(screen.queryByTestId('five-states-error')).not.toBeInTheDocument();
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 2) });
      mockedGet.mockClear();
      await user.click(within(zinc).getByRole('button', { name: states.retry }));
      // 그 묶음만 다시 부른다.
      await waitFor(() => expect(groupCalls()).toEqual(['ZINC_PLATING']));
      await waitFor(() =>
        expect(groupTitles()).toEqual([
          '아연도금(전기아연도금) · 1곳',
          '아노다이징(양극산화피막) · 2곳',
        ]),
      );
    });

    it('한 공정이 50곳을 넘으면 그 묶음 끝에 "이 공정만 보기" 링크가 그 공정(같은 지역·산업)으로 간다', async () => {
      mockedGet.mockImplementation((_page, _size, _signal, filters) => {
        if (!filters?.process) return Promise.resolve(reply([apjeong], { ...MENU, total: 60 }));
        const group =
          filters.process === 'ZINC_PLATING' ? cards('zinc', GROUP_PAGE_SIZE) : cards('ano', 1);
        return Promise.resolve(
          reply(group, { ...MENU, total: filters.process === 'ZINC_PLATING' ? 57 : 1 }),
        );
      });
      renderPage('/opportunities?region=아산시');
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      expect(groupTitles()[0]).toBe('아연도금(전기아연도금) · 아산시 · 57곳');
      const zinc = screen.getByTestId('process-group-ZINC_PLATING');
      expect(within(zinc).getAllByTestId('opportunity-card')).toHaveLength(GROUP_PAGE_SIZE);
      const more = within(zinc).getByTestId('process-group-more');
      expect(more).toHaveTextContent(/^이 공정만 보기$/);
      expect(more).toHaveAttribute(
        'href',
        `/opportunities?process=ZINC_PLATING&region=${encodeURIComponent('아산시')}`,
      );
      expect(
        within(screen.getByTestId('process-group-ANODIZING')).queryByTestId('process-group-more'),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument();
    });

    it('묶음 보기에서 공정을 고르면 그 공정만 보이고 묶음·"공정별로 묶어 보는 중"은 사라지며 그 공정을 기억한다', async () => {
      const user = userEvent.setup();
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
      renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
      mockedGet.mockClear();
      await user.selectOptions(screen.getByTestId('list-process-select'), 'ANODIZING');
      await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(1));
      expect(lastFilters()).toEqual({ ...HOME_FILTERS, process: 'ANODIZING' });
      expect(locationText()).toBe('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      expect(screen.queryByTestId('process-group-title')).not.toBeInTheDocument();
      expect(screen.getByTestId('list-total')).toHaveTextContent(/^전체 1곳$/);
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe(
        'ANODIZING',
      );
      expect(remembered()).toBe('ANODIZING');
    });

    it('공정 하나를 보다가 "전체(공정별로 묶음)"를 고르면 묶음 보기로 돌아가고 그렇게 기억한다', async () => {
      const user = userEvent.setup();
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
      renderPage('/opportunities?process=ANODIZING&region=아산시');
      await screen.findByTestId('opportunity-card');
      expect(remembered()).toBe('ANODIZING');
      await user.selectOptions(screen.getByTestId('list-process-select'), '');
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      // 공정을 바꾸면 지역·산업은 전체로 돌아가는 기존 규칙 그대로다.
      expect(locationText()).toBe('/opportunities');
      expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
    });

    it('공정을 본 뒤 공정 없이 목록을 다시 열면 지난번에 본 공정으로 바로 열린다', async () => {
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      const first = renderPage('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      expect(remembered()).toBe('ANODIZING');
      first.unmount();
      mockedGet.mockClear();
      renderPage();
      await screen.findByTestId('opportunity-card');
      expect(locationText()).toBe('/opportunities?process=ANODIZING');
      expect(mockedGet).toHaveBeenCalledTimes(2);
      expect(mockedGet.mock.calls[0][3]).toEqual(HOME_FILTERS);
      expect(mockedGet.mock.calls[1][3]).toEqual({ ...HOME_FILTERS, process: 'ANODIZING' });
      expect(screen.queryByTestId('process-group-title')).not.toBeInTheDocument();
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe(
        'ANODIZING',
      );
    });

    it('묶음 보기를 본 뒤 공정 없이 목록을 다시 열면 묶음 보기로 열린다', async () => {
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
      const first = renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
      first.unmount();
      mockedGet.mockClear();
      renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      expect(locationText()).toBe('/opportunities');
      expect(groupCalls()).toEqual([null, 'ZINC_PLATING', 'ANODIZING']);
    });

    it('다른 공정으로 바꾸면 기억도 그 공정으로 바뀐다(0곳인 공정도)', async () => {
      const user = userEvent.setup();
      mockedGet.mockImplementation((_page, _size, _signal, filters) =>
        Promise.resolve(
          filters?.process === 'CHROME_PLATING'
            ? reply([], { ...MENU, regionCounts: [], industryCounts: [], total: 0 })
            : reply([apjeong], MENU),
        ),
      );
      renderPage('/opportunities?process=ZINC_PLATING');
      await screen.findByTestId('opportunity-card');
      expect(remembered()).toBe('ZINC_PLATING');
      await user.selectOptions(screen.getByTestId('list-process-select'), 'CHROME_PLATING');
      await screen.findByText(listFilters.processEmpty);
      expect(remembered()).toBe('CHROME_PLATING');
    });

    it('기억한 공정이 더는 없는 공정이면 묶음 보기로 열고 기억도 묶음 보기로 바꾼다', async () => {
      window.localStorage.setItem(LAST_PROCESS_STORAGE_KEY, 'OLD_PROCESS');
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
      renderPage();
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      expect(locationText()).toBe('/opportunities');
      expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
    });

    it('주소의 공정이 선택지에 없는 값이면 그 값만 지우고 묶음 보기로 돌아간다(지역은 남는다)', async () => {
      serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
      renderPage('/opportunities?process=NOT_A_PROCESS&region=아산시');
      await waitFor(() => expect(groupTitles()).toHaveLength(2));
      expect(locationParams()).toEqual({ region: '아산시' });
      expect(mockedGet.mock.calls[0][3]).toEqual({
        ...HOME_FILTERS,
        process: 'NOT_A_PROCESS',
        region: '아산시',
      });
      expect(groupCalls().slice(1)).toEqual([null, 'ZINC_PLATING', 'ANODIZING']);
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe('');
      expect(groupTitles()[0]).toBe('아연도금(전기아연도금) · 아산시 · 1곳');
      // 틀린 공정은 기억하지 않는다.
      expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
    });

    it('주소의 공정이 선택지에 없는 값이어도 기억한 공정이 있으면 그 공정으로 연다', async () => {
      window.localStorage.setItem(LAST_PROCESS_STORAGE_KEY, 'ZINC_PLATING');
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=NOT_A_PROCESS');
      await waitFor(() => expect(locationText()).toBe('/opportunities?process=ZINC_PLATING'));
      await waitFor(() =>
        expect(lastFilters()).toEqual({ ...HOME_FILTERS, process: 'ZINC_PLATING' }),
      );
      await screen.findByTestId('opportunity-card');
    });

    it.each([
      ['/opportunities?q=A정밀', { q: 'A정밀' }],
      ['/opportunities?bookmarked=true', { bookmarked: 'true' }],
      ['/opportunities?filter=NOT_CONTACTED', { filter: 'NOT_CONTACTED' }],
      ['/opportunities?stage=IN_PROGRESS', { stage: 'IN_PROGRESS' }],
    ])(
      '%s 는 묶음 없이 지금처럼 한 목록으로 나오고, 기억한 공정으로 바뀌지도 않는다',
      async (url, expected) => {
        window.localStorage.setItem(LAST_PROCESS_STORAGE_KEY, 'ANODIZING');
        mockedGet.mockResolvedValue(reply([apjeong], MENU));
        renderPage(url);
        await screen.findByTestId('opportunity-card');
        // 목록은 한 번만 부른다(관심 기업 보기의 "의견 전" 띠 요청은 목록 요청이 아니라 세지 않는다, #981).
        expect(listCalls()).toHaveLength(1);
        expect(listCalls()[0][3]).toEqual({ ...NO_FILTERS, ...expected });
        expect(screen.queryByTestId('process-group-title')).not.toBeInTheDocument();
        expect(screen.getByTestId('list-total')).toHaveTextContent(/^전체 1곳$/);
        expect(screen.getByTestId('location')).toHaveTextContent(url);
        // 공정 없이 본 목록은 기억을 바꾸지 않는다.
        expect(remembered()).toBe('ANODIZING');
      },
    );

    it('공정 선택지가 하나도 오지 않으면(공정 자료 없음) 묶지 않고 온 목록을 그대로 보인다', async () => {
      mockedGet.mockResolvedValue(reply([apjeong]));
      renderPage();
      await screen.findByTestId('opportunity-card');
      expect(mockedGet).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('process-group-title')).not.toBeInTheDocument();
      expect(screen.queryByTestId('list-process-select')).not.toBeInTheDocument();
    });

    it('브라우저 저장소를 쓸 수 없어도 묶음 보기로 열리고 공정을 고를 수 있다', async () => {
      const user = userEvent.setup();
      const blocked = () => {
        throw new Error('저장소 사용 불가');
      };
      const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
      const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
      try {
        serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
        renderPage();
        await waitFor(() => expect(groupTitles()).toHaveLength(2));
        await user.selectOptions(screen.getByTestId('list-process-select'), 'ANODIZING');
        await waitFor(() => expect(locationText()).toBe('/opportunities?process=ANODIZING'));
        await screen.findByTestId('opportunity-card');
        expect(screen.queryByTestId('process-group-title')).not.toBeInTheDocument();
      } finally {
        getSpy.mockRestore();
        setSpy.mockRestore();
      }
    });

    describe('정렬 줄의 "전체 보기" — 공정 상관없이 한 줄로 (#516)', () => {
      it('누르면 주소에 view=all이 남고, 공정 없는 요청 하나의 카드를 묶음 없이 한 줄로 보이며 순위 번호는 숨긴다. 전체 보기로 기억한다', async () => {
        const user = userEvent.setup();
        serveGroups({ ZINC_PLATING: cards('zinc', 2), ANODIZING: cards('ano', 3) });
        renderPage();
        await waitFor(() => expect(groupTitles()).toHaveLength(2));
        expect(screen.getByTestId('list-view-all')).toHaveAttribute('aria-pressed', 'false');
        await user.click(screen.getByTestId('list-view-all'));
        await waitFor(() => expect(locationParams()).toEqual({ view: 'all' }));
        await screen.findByTestId('opportunity-card');
        expect(screen.queryAllByTestId('process-group-title')).toHaveLength(0);
        expect(screen.getAllByTestId('opportunity-card')).toHaveLength(1);
        expect(screen.queryByTestId('card-rank')).not.toBeInTheDocument();
        expect(screen.getByText(/공정 상관없이 한 줄로 보는 중/)).toBeInTheDocument();
        expect(screen.getByTestId('list-view-all')).toHaveAttribute('aria-pressed', 'true');
        // 전체 보기 요청은 공정 없이 한 번이고 `view`는 서버에 보내지 않는다.
        expect(lastFilters()?.process).toBeNull();
        expect(lastFilters()).not.toHaveProperty('view');
        expect(remembered()).toBe(FLAT_VIEW_CHOICE);
        // 공정 선택란은 그대로 있고 맨 위는 묶지 않으므로 "전체"다.
        expect(
          within(screen.getByTestId('list-process-select')).getAllByRole('option')[0],
        ).toHaveTextContent(listFilters.all);
      });

      it('다시 누르면 묶음 보기로 돌아가고 그렇게 기억한다', async () => {
        const user = userEvent.setup();
        serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
        renderPage('/opportunities?view=all');
        await screen.findByTestId('opportunity-card');
        expect(remembered()).toBe(FLAT_VIEW_CHOICE);
        await user.click(screen.getByTestId('list-view-all'));
        await waitFor(() => expect(groupTitles()).toHaveLength(2));
        expect(locationParams()).toEqual({});
        expect(remembered()).toBe(GROUPED_VIEW_CHOICE);
        expect(screen.getByTestId('list-view-all')).toHaveAttribute('aria-pressed', 'false');
      });

      it('지난번에 전체 보기를 봤으면 공정 없이 열 때 전체 보기로 열린다', async () => {
        window.localStorage.setItem(LAST_PROCESS_STORAGE_KEY, FLAT_VIEW_CHOICE);
        serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
        renderPage();
        await screen.findByTestId('opportunity-card');
        expect(locationParams()).toEqual({ view: 'all' });
        expect(screen.queryAllByTestId('process-group-title')).toHaveLength(0);
        expect(screen.getByTestId('list-view-all')).toHaveAttribute('aria-pressed', 'true');
      });

      it('전체 보기에서 공정을 고르면 전체 보기에서 나와 그 공정 보기가 되고, "최근 들어온 순"은 전체 보기에서도 요청에 들어간다', async () => {
        const user = userEvent.setup();
        serveGroups({ ZINC_PLATING: cards('zinc', 1), ANODIZING: cards('ano', 1) });
        renderPage('/opportunities?view=all&sort=recent');
        await screen.findByTestId('opportunity-card');
        expect(lastFilters()).toMatchObject({ sort: 'recent' });
        expect(lastFilters()?.process).toBeNull();
        await user.selectOptions(screen.getByTestId('list-process-select'), 'ANODIZING');
        await waitFor(() =>
          expect(locationParams()).toEqual({ process: 'ANODIZING', sort: 'recent' }),
        );
        expect(screen.getByTestId('list-view-all')).toHaveAttribute('aria-pressed', 'false');
        expect(remembered()).toBe('ANODIZING');
      });

      it('검색·관심 기업·대시보드 칸 보기에는 "전체 보기" 단추가 없다', async () => {
        mockedGet.mockResolvedValue(reply([apjeong], MENU));
        for (const url of [
          '/opportunities?q=A정밀',
          '/opportunities?bookmarked=true',
          '/opportunities?filter=NOT_CONTACTED',
        ]) {
          cleanup();
          renderPage(url);
          await screen.findByTestId('opportunity-card');
          expect(screen.queryByTestId('list-view-all')).not.toBeInTheDocument();
        }
      });
    });
  });

  describe('회사 이름 검색', () => {
    it('검색하면 고른 조건과 상관없이 검색어만 서버에 보내고, 결과 위에 "전체 후보에서 찾은 결과"와 검색어를 보인다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING&region=아산시&industry=자동차 부품');
      await screen.findByTestId('opportunity-card');
      await searchFor(user, '코파스');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '코파스' }));
      // 주소에는 고른 조건이 그대로 남고 검색어가 더해진다(#719). 서버에는 검색어만 간다.
      expect(locationParams()).toEqual({
        process: 'ANODIZING',
        region: '아산시',
        industry: '자동차 부품',
        q: '코파스',
      });
      const line = await screen.findByTestId('list-search-line');
      expect(line).toHaveTextContent('전체 후보에서 찾은 결과');
      expect(screen.getByTestId('list-search-query')).toHaveTextContent(/^코파스$/);
      // 검색 칸은 검색 중에도 보이고 지금 검색어가 들어 있다.
      expect(screen.getByTestId('list-search-input')).toHaveValue('코파스');
    });

    // #719: 검색해도 지금 보기·조건을 정하는 주소 값은 남는다(서버에는 여전히 검색어만 간다).
    it.each([
      ['전체 보기', '/opportunities?view=all', { view: 'all' }],
      ['관심 기업 보기', '/opportunities?bookmarked=true', { bookmarked: 'true' }],
      ['제외한 회사 보기', '/opportunities?excluded=true', { excluded: 'true' }],
      [
        '정렬·거리·함께 보기',
        '/opportunities?process=ANODIZING&sort=distance&maxDistanceKm=50&withBookmarked=true',
        { process: 'ANODIZING', sort: 'distance', maxDistanceKm: '50', withBookmarked: 'true' },
      ],
    ])('%s에서 검색해도 주소의 보기·조건 값이 빠지지 않는다', async (_name, url, kept) => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage(url, { distanceFilterPresetsKm: [30, 50, 100] } as unknown as ConfigUi);
      await screen.findByTestId('opportunity-card');
      await searchFor(user, '코파스');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '코파스' }));
      expect(locationParams()).toEqual({ ...kept, q: '코파스' });
      // 다른 이름으로 다시 검색해도 그대로다.
      await searchFor(user, '명화금속');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '명화금속' }));
      expect(locationParams()).toEqual({ ...kept, q: '명화금속' });
      await user.click(screen.getByTestId('list-search-clear'));
      await waitFor(() => expect(locationParams()).toEqual(kept));
    });

    it('검색 주소를 새로 열어(직전 주소를 모름) [검색 지우기]를 눌러도 주소에 남은 보기로 돌아간다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?view=all&q=코파스');
      await screen.findByTestId('opportunity-card');
      expect(mockedGet.mock.calls[0][3]).toEqual({ ...NO_FILTERS, q: '코파스' });
      await user.click(screen.getByTestId('list-search-clear'));
      await waitFor(() => expect(locationText()).toBe('/opportunities?view=all'));
    });

    it('Given 검색 중 / When 검색 칸을 비우고 Enter / Then [검색 지우기]와 같이 검색이 풀린다 (#719 후속)', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?view=all&q=코파스');
      await screen.findByTestId('opportunity-card');
      await user.clear(screen.getByTestId('list-search-input'));
      await user.type(screen.getByTestId('list-search-input'), '{Enter}');
      await waitFor(() => expect(locationText()).toBe('/opportunities?view=all'));
    });

    it('Given 검색 중이 아님 / When 빈 칸으로 Enter / Then 아무 일도 없다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?view=all');
      await screen.findByTestId('opportunity-card');
      const calls = mockedGet.mock.calls.length;
      await user.type(screen.getByTestId('list-search-input'), '{Enter}');
      expect(locationText()).toBe('/opportunities?view=all');
      expect(mockedGet.mock.calls.length).toBe(calls);
    });

    it('검색 중에는 공정·지역·산업 선택란이 숨는다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      expect(screen.getByTestId('list-process-select')).toBeInTheDocument();
      expect(screen.getByTestId('list-region-select')).toBeInTheDocument();
      expect(screen.getByTestId('list-industry-select')).toBeInTheDocument();
      await searchFor(user, '코파스');
      await screen.findByTestId('list-search-line');
      expect(screen.queryByTestId('list-process-select')).not.toBeInTheDocument();
      expect(screen.queryByTestId('list-region-select')).not.toBeInTheDocument();
      expect(screen.queryByTestId('list-industry-select')).not.toBeInTheDocument();
    });

    it('Enter로도 검색하고, 앞뒤 공백은 떼고 보낸다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      await user.type(screen.getByTestId('list-search-input'), '  명화금속 {Enter}');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '명화금속' }));
    });

    it('[검색 지우기]를 누르면 검색하기 직전에 고른 공정·지역·산업으로 돌아간다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING&region=아산시&industry=자동차 부품');
      await screen.findByTestId('opportunity-card');
      await searchFor(user, '코파스');
      await user.click(await screen.findByTestId('list-search-clear'));
      await waitFor(() =>
        expect(lastFilters()).toEqual({
          ...HOME_FILTERS,
          process: 'ANODIZING',
          region: '아산시',
          industry: '자동차 부품',
        }),
      );
      expect(locationParams()).toEqual({
        process: 'ANODIZING',
        region: '아산시',
        industry: '자동차 부품',
      });
      expect(screen.queryByTestId('list-search-line')).not.toBeInTheDocument();
      expect(screen.getByTestId('list-search-input')).toHaveValue('');
      expect((screen.getByTestId('list-process-select') as HTMLSelectElement).value).toBe(
        'ANODIZING',
      );
      expect((screen.getByTestId('list-region-select') as HTMLSelectElement).value).toBe('아산시');
    });

    it('검색 중에 다른 이름으로 다시 검색해도 [검색 지우기]는 처음 검색하기 전 주소로 돌아간다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING&region=아산시');
      await screen.findByTestId('opportunity-card');
      await searchFor(user, '코파스');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '코파스' }));
      await searchFor(user, '명화금속');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '명화금속' }));
      await user.click(screen.getByTestId('list-search-clear'));
      await waitFor(() =>
        expect(locationParams()).toEqual({ process: 'ANODIZING', region: '아산시' }),
      );
    });

    it('관심 기업 보기에서 검색하면 검색어만 보내고, [검색 지우기]로 관심 기업 보기(의견 거르기 포함)로 돌아간다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?bookmarked=true&opinion=NEED_CHECK');
      await screen.findByTestId('opportunity-card');
      // 관심 기업 보기에도 공정 선택란(#516)과 검색 칸이 있다.
      expect(screen.getByTestId('list-process-select')).toBeInTheDocument();
      await searchFor(user, '코파스');
      await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '코파스' }));
      expect(locationParams()).toEqual({ bookmarked: 'true', opinion: 'NEED_CHECK', q: '코파스' });
      expect(screen.queryByTestId('list-bookmarked-view')).not.toBeInTheDocument();
      await user.click(screen.getByTestId('list-search-clear'));
      await waitFor(() =>
        expect(lastFilters()).toEqual({
          ...NO_FILTERS,
          bookmarked: 'true',
          opinion: 'NEED_CHECK',
        }),
      );
      expect(locationParams()).toEqual({ bookmarked: 'true', opinion: 'NEED_CHECK' });
      expect(screen.getByTestId('list-bookmarked-title')).toBeInTheDocument();
      expect(screen.getByTestId('list-opinion-NEED_CHECK')).toHaveAttribute('aria-pressed', 'true');
    });

    it.each([
      ['/opportunities?filter=NOT_CONTACTED', { filter: 'NOT_CONTACTED' }],
      ['/opportunities?stage=IN_PROGRESS', { stage: 'IN_PROGRESS' }],
    ])(
      '대시보드 칸으로 넘어온 목록(%s)에서도 검색 칸이 보이고, 검색 뒤 [검색 지우기]로 그 목록에 돌아간다',
      async (url, expected) => {
        const user = userEvent.setup();
        mockedGet.mockResolvedValue(reply([apjeong], MENU));
        renderPage(url);
        await screen.findByTestId('opportunity-card');
        expect(screen.queryByTestId('list-process-select')).not.toBeInTheDocument();
        await searchFor(user, '코파스');
        await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, q: '코파스' }));
        expect(screen.queryByTestId('list-filter-line')).not.toBeInTheDocument();
        await user.click(screen.getByTestId('list-search-clear'));
        await waitFor(() => expect(lastFilters()).toEqual({ ...NO_FILTERS, ...expected }));
        expect(locationText()).toBe(url);
      },
    );

    it('직전 주소를 모르면(대시보드 검색으로 바로 넘어온 주소) [검색 지우기]는 조건 없는 목록으로 간다', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong]));
      renderPage('/opportunities?q=A정밀');
      await screen.findByTestId('opportunity-card');
      expect(mockedGet.mock.calls[0][3]).toEqual({ ...NO_FILTERS, q: 'A정밀' });
      expect(screen.getByTestId('list-search-query')).toHaveTextContent(/^A정밀$/);
      expect(screen.getByTestId('list-search-input')).toHaveValue('A정밀');
      await user.click(screen.getByTestId('list-search-clear'));
      await waitFor(() => expect(lastFilters()).toEqual(HOME_FILTERS));
      expect(locationText()).toBe('/opportunities');
    });

    it('빈 검색어·공백만 있는 검색어로는 검색하지 않는다(요청도 주소도 그대로)', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      const calls = mockedGet.mock.calls.length;
      await user.click(screen.getByTestId('list-search-button'));
      await user.type(screen.getByTestId('list-search-input'), '   {Enter}');
      expect(mockedGet).toHaveBeenCalledTimes(calls);
      expect(locationText()).toBe('/opportunities?process=ANODIZING');
      expect(screen.queryByTestId('list-search-line')).not.toBeInTheDocument();
    });

    it('검색 결과가 0곳이면 "이 이름으로 찾은 후보가 없습니다"를 보이고 검색 칸과 [검색 지우기]는 남는다', async () => {
      mockedGet.mockResolvedValue(reply([], { ...MENU, total: 0 }));
      renderPage('/opportunities?q=없는회사');
      expect(await screen.findByText('이 이름으로 찾은 후보가 없습니다')).toBeInTheDocument();
      expect(listSearch.empty).toBe('이 이름으로 찾은 후보가 없습니다');
      expect(screen.getByTestId('list-search-input')).toHaveValue('없는회사');
      expect(screen.getByTestId('list-search-clear')).toBeInTheDocument();
    });

    it('주소에 검색어와 다른 조건이 같이 적혀 있어도 서버에는 검색어만 보낸다', async () => {
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?q=A정밀&process=ANODIZING&region=아산시&bookmarked=true');
      await screen.findByTestId('opportunity-card');
      expect(mockedGet).toHaveBeenCalledTimes(1);
      expect(mockedGet.mock.calls[0][3]).toEqual({ ...NO_FILTERS, q: 'A정밀' });
      expect(screen.queryByTestId('list-process-select')).not.toBeInTheDocument();
      expect(screen.queryByTestId('list-bookmarked-view')).not.toBeInTheDocument();
    });

    it('검색 중에도 [관심 기업만 보기] 단추는 없다(#762: 왼쪽 메뉴 "관심 기업"으로 간다)', async () => {
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?q=A정밀');
      await screen.findByTestId('opportunity-card');
      expect(screen.queryByTestId('list-bookmarked-on')).not.toBeInTheDocument();
    });

    it('목록을 불러오지 못했을 때도 검색 칸은 보인다', async () => {
      mockedGet.mockRejectedValue(new Error('network'));
      renderPage('/opportunities?process=ANODIZING');
      await screen.findByRole('alert');
      expect(screen.getByTestId('list-search-input')).toBeInTheDocument();
    });
  });

  describe('정렬', () => {
    it('"추천 순"이 골라져 있으면 서버에 세 묶음 순(`sort=contact`, #610)으로 달라고 하고 주소에는 남기지 않는다', async () => {
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      const group = screen.getByRole('group', { name: listSearch.sortLabel });
      expect(within(group).getByRole('button', { name: '추천 순' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(locationText()).toBe('/opportunities?process=ANODIZING');
      for (const call of mockedGet.mock.calls) expect(call[3]).toMatchObject({ sort: 'contact' });
    });

    it('"가까운 순"을 누르면 주소에 sort=distance가 남고 서버에도 distance로 부른다(#666)', async () => {
      const user = userEvent.setup();
      mockedGet.mockResolvedValue(reply([{ ...apjeong, distanceKm: 8.2 }], MENU));
      renderPage('/opportunities?process=ANODIZING');
      await screen.findByTestId('opportunity-card');
      await user.click(screen.getByTestId('list-sort-distance'));
      await waitFor(() => expect(lastFilters()).toMatchObject({ sort: 'distance' }));
      expect(locationParams()).toEqual({ process: 'ANODIZING', sort: 'distance' });
      expect(screen.getByTestId('list-sort-distance')).toHaveAttribute('aria-pressed', 'true');
      // (바뀜 #987, PM 결정 2026-11-28) 예전 기대: 줄에 "거산에서 8.2km"가 보인다.
      // 지금: 거래처 후보 줄에는 거리를 보이지 않는다(정렬 [가까운 순]과 거리 고르기는 그대로다).
      expect(screen.getByTestId('opportunity-card')).toHaveAttribute('data-layout', 'table');
      expect(screen.queryByTestId('card-distance-tag')).not.toBeInTheDocument();
      expect(screen.getByTestId('opportunity-card')).not.toHaveTextContent('거산에서');
    });

    it('거리 범위는 설정 선택지로 고르고 서버에 maxDistanceKm로 보내며, 선택지에 없는 주소 값은 무시한다(#666)', async () => {
      const user = userEvent.setup();
      const config = { distanceFilterPresetsKm: [30, 50, 100] } as unknown as ConfigUi;
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage('/opportunities?process=ANODIZING&maxDistanceKm=70', config);
      await screen.findByTestId('opportunity-card');
      expect(lastFilters()).not.toHaveProperty('maxDistanceKm');
      expect(screen.getByTestId('list-distance-select')).toHaveValue('');
      await user.selectOptions(screen.getByTestId('list-distance-select'), '50');
      await waitFor(() => expect(lastFilters()).toMatchObject({ maxDistanceKm: '50' }));
      expect(locationParams()).toMatchObject({ maxDistanceKm: '50' });
    });

    it.each([
      '/opportunities?q=A정밀',
      '/opportunities?bookmarked=true',
      '/opportunities?filter=NOT_CONTACTED',
    ])('정렬 묶음은 %s 에서도 보이고 추천 순(`sort=contact`)으로 부른다', async (url) => {
      mockedGet.mockResolvedValue(reply([apjeong], MENU));
      renderPage(url);
      await screen.findByTestId('opportunity-card');
      expect(screen.getByTestId('list-sort-rank')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('list-sort-distance')).toHaveAttribute('aria-pressed', 'false');
      // 목록 요청은 모두 추천 순으로 부른다. 관심 기업 보기의 "의견 전" 띠 요청은 곳 수만 읽어 정렬이 없다(#981).
      // 목록 요청이 하나도 없으면 아래 반복이 빈 채로 통과하므로 개수도 본다.
      expect(listCalls().length).toBeGreaterThan(0);
      for (const call of listCalls()) expect(call[3]).toMatchObject({ sort: 'contact' });
    });
  });

  describe('순위 번호', () => {
    it('공정 하나를 고른 목록에서는 카드에 순위 번호가 보인다', async () => {
      mockedGet.mockResolvedValue(reply([apjeong], { processCounts: NINE }));
      renderPage('/opportunities?process=ANODIZING');
      const card = await screen.findByTestId('opportunity-card');
      expect(within(card).getByTestId('card-rank')).toHaveTextContent('1');
    });

    it.each([
      ['검색 결과', '/opportunities?q=A정밀'],
      ['관심 기업 목록', '/opportunities?bookmarked=true'],
      ['대시보드 칸으로 넘어온 목록', '/opportunities?filter=NEED_CHECK'],
      ['영업 단계로 넘어온 목록', '/opportunities?stage=IN_PROGRESS'],
    ])('%s처럼 공정이 섞인 목록에서는 순위 번호를 숨긴다 (PM 결정 2026-11-06)', async (_, path) => {
      mockedGet.mockResolvedValue(reply([apjeong], { processCounts: NINE }));
      renderPage(path);
      const card = await screen.findByTestId('opportunity-card');
      expect(within(card).queryByTestId('card-rank')).not.toBeInTheDocument();
      expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent('A정밀');
    });
  });
});
