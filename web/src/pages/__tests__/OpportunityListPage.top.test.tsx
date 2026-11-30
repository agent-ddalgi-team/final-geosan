// 거래처 후보 화면 맨 위 "먼저 볼 후보"(#1027, PM 결정 2026-11-30): 영업 홈에 있던 3곳 카드가 이 화면 제목 아래 ·
// 조건 줄 위에 놓인다. 아래 목록에서 공정·지역·정렬을 무엇으로 고르든 같은 3곳이고, 못 읽거나 후보가 없으면 이 칸만 안 보인다.
// #1036(PM 결정 2026-11-30): 검색 중 · 제외한 회사 보기에서는 이 칸이 없고, 목록에서 [관심]을 누른 회사는 바로 빠진다.
// 다른 OpportunityListPage 시험 파일은 목록 요청의 횟수·순서를 보느라 이 칸을 비워 두므로, 여기서는 진짜 부품으로 본다.
// 서버 호출(getOpportunities)은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사는 모두 가상이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import OpportunityListPage, { PAGE_SIZE } from '../OpportunityListPage';
import type { ListView } from '../OpportunityListPage';
import { ApiError, getOpportunities, putBookmark } from '../../api/client';
import type { Envelope, OpportunityCard } from '../../api/types';
import { FrameContext } from '../../components/frame/FrameContext';
import { TOP_COUNT } from '../../components/list/TopCandidates';
import { frame, states } from '../../labels/ko';
import listFixture from '../../test/fixtures/opportunities-apjeong.json';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  getOpportunities: vi.fn(),
  putBookmark: vi.fn(),
}));

const mockedGet = vi.mocked(getOpportunities);
const mockedPut = vi.mocked(putBookmark);
type ListReply = Envelope<OpportunityCard[]>;

const apjeong = listFixture.data[0] as unknown as OpportunityCard;
const TABS = [
  { processCode: 'ZINC_PLATING', processName: '전기아연도금', count: 9 },
  { processCode: 'ANODIZING', processName: '아노다이징', count: 10 },
];

function topCard(oppId: string, title: string): OpportunityCard {
  return {
    oppId,
    title,
    rank: 1,
    reason: `${title} 추천 근거`,
    isVirtual: true,
  } as OpportunityCard;
}
const TOP_THREE = [
  topCard('opp-k', 'K산업(가상) · 볼트'),
  topCard('opp-v', 'V기공(가상) · 컨베이어 체결 부품'),
  topCard('opp-d', 'AD산업(가상) · 로봇 암 커버'),
];

function reply(items: OpportunityCard[], meta = {}): ListReply {
  return { data: items, meta: { total: items.length, ...meta } };
}
const listReply = () => reply([apjeong], { processCounts: TABS });

/** 맨 위 칸의 요청은 한 번에 3곳만 달라고 한다. 목록은 20곳씩이다(쪽 크기로 둘을 가른다). */
const isTopCall = (call: unknown[]) => call[1] === TOP_COUNT;
const topCalls = () => mockedGet.mock.calls.filter(isTopCall);
const listCalls = () => mockedGet.mock.calls.filter((call) => call[1] === PAGE_SIZE);

/** 맨 위 칸 요청과 목록 요청에 서로 다른 응답을 준다. */
function serve(top: () => Promise<ListReply>, list: () => Promise<ListReply>) {
  mockedGet.mockImplementation((_page, pageSize) => (pageSize === TOP_COUNT ? top() : list()));
}

function renderPage(initial = '/opportunities?process=ANODIZING', view: ListView = 'all') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <FrameContext.Provider
        value={{
          config: null,
          staffKey: 'park-lee',
          setStaffKey: () => {},
          canRecord: true,
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <OpportunityListPage view={view} />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

function follows(before: Element, after: Element) {
  return Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('거래처 후보 › 맨 위 "먼저 볼 후보" (#1027)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockedGet.mockReset();
    mockedPut.mockReset();
  });

  it('Given 추천 순 맨 위 3곳이 있다 When 거래처 후보를 연다 Then 제목 아래 · 조건 줄과 목록 위에 01·02·03 카드가 보이고, 회사 이름은 기업 상세로 간다', async () => {
    serve(
      () => Promise.resolve(reply(TOP_THREE)),
      () => Promise.resolve(listReply()),
    );
    renderPage();
    const top = await screen.findByTestId('list-top');
    const listCard = await screen.findByTestId('opportunity-card');

    expect(within(top).getByRole('heading', { level: 2 })).toHaveTextContent('먼저 볼 후보');
    expect(top).toHaveTextContent('거래처 후보 추천 순 맨 위 3곳');
    const cards = within(top).getAllByTestId('list-top-card');
    expect(cards.map((el) => within(el).getByTestId('list-top-number').textContent)).toEqual([
      '01',
      '02',
      '03',
    ]);
    expect(cards[0]).toHaveTextContent('K산업(가상)');
    expect(cards[0]).toHaveTextContent('볼트');
    expect(cards[0]).toHaveTextContent('K산업(가상) · 볼트 추천 근거');
    expect(within(cards[0]).getByTestId('list-top-name')).toHaveAttribute(
      'href',
      '/opportunities/opp-k',
    );
    // 가상 회사에는 "가상 사례" 표시가 붙는다(가상 데이터 표시 규칙).
    expect(within(cards[0]).getByTestId('list-top-virtual')).toHaveTextContent('가상 사례');

    // 자리: 페이지 제목 → 먼저 볼 후보 → 조건 줄과 목록이 든 칸. 목록 칸 안에 들어가지 않는다.
    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toHaveTextContent(frame.pageTitleList);
    const panel = screen.getByTestId('list-panel');
    expect(follows(title, top)).toBe(true);
    expect(follows(top, panel)).toBe(true);
    expect(top.nextElementSibling).toBe(panel);
    expect(panel).not.toContainElement(top);
    expect(panel).toContainElement(listCard);
    expect(panel).toContainElement(screen.getByTestId('list-sort'));

    // 이미 거래처 후보 화면이므로 "후보 모두 보기" 링크는 없다.
    expect(screen.queryByText('후보 모두 보기')).not.toBeInTheDocument();
    expect(within(top).getAllByRole('link')).toHaveLength(TOP_COUNT);
  });

  it('Given 주소에 공정·지역 조건이 있다 When 화면이 열리고 정렬을 바꾼다 Then 맨 위 3곳은 추천 순 · 관심 기업 빼기 조건으로 한 번만 부르고 고른 조건을 따르지 않는다', async () => {
    const user = userEvent.setup();
    serve(
      () => Promise.resolve(reply(TOP_THREE)),
      () => Promise.resolve(listReply()),
    );
    renderPage('/opportunities?process=ANODIZING&region=아산시');
    await screen.findByTestId('list-top');
    await screen.findByTestId('opportunity-card');

    expect(topCalls()).toHaveLength(1);
    const [page, , , filters] = topCalls()[0];
    expect(page).toBe(1);
    expect(filters).toEqual({ sort: 'contact', hideBookmarked: 'true' });
    // 목록은 고른 조건을 그대로 보낸다(이 칸 때문에 달라지지 않는다).
    expect(listCalls()).toHaveLength(1);
    expect(listCalls()[0][3]).toMatchObject({ process: 'ANODIZING', region: '아산시' });

    await user.click(screen.getByTestId('list-sort-recent'));
    await waitFor(() => expect(listCalls()).toHaveLength(2));
    expect(listCalls()[1][3]).toMatchObject({ sort: 'recent' });
    // 목록만 다시 부른다. 맨 위 칸은 그대로다.
    expect(topCalls()).toHaveLength(1);
    expect(within(screen.getByTestId('list-top')).getAllByTestId('list-top-card')).toHaveLength(3);
  });

  // #1036(PM 결정 2026-11-30)로 바뀐 시험: #1027 때는 검색해도 맨 위 3곳을 그대로 보였다(검색어 없이 부름).
  // 검색 · 제외한 회사 보기는 "찾는 회사를 보는 중"이라 이제 이 칸을 그리지 않고 요청도 보내지 않는다.
  it.each([
    ['회사 이름으로 검색한 주소', '/opportunities?q=A정밀', { q: 'A정밀' }],
    ['제외한 회사 보기 주소', '/opportunities?excluded=true', { opinion: 'NOT_TARGET' }],
    ['예전 관심 기업 보기 주소', '/opportunities?bookmarked=true', { bookmarked: 'true' }],
  ])(
    'Given %s When 화면이 열린다 Then "먼저 볼 후보"는 없고 그 요청도 보내지 않으며 목록은 그 조건으로 부른다',
    async (_name, address, listFilter) => {
      serve(
        () => Promise.resolve(reply(TOP_THREE)),
        () => Promise.resolve(listReply()),
      );
      renderPage(address);
      await screen.findByTestId('opportunity-card');
      expect(listCalls()[0][3]).toMatchObject(listFilter);
      expect(topCalls()).toHaveLength(0);
      expect(screen.queryByTestId('list-top')).not.toBeInTheDocument();
      // 제목 바로 아래가 목록 칸이다(빈 자리가 남지 않는다).
      expect(screen.getByRole('heading', { level: 1 }).closest('header')?.nextElementSibling).toBe(
        screen.getByTestId('list-panel'),
      );
    },
  );

  it('Given 맨 위 3곳이 보인다 When [제외한 회사 보기]를 누른다 Then 칸이 사라지고 그 요청을 더 보내지 않는다', async () => {
    const user = userEvent.setup();
    serve(
      () => Promise.resolve(reply(TOP_THREE)),
      () => Promise.resolve(listReply()),
    );
    renderPage('/opportunities?view=all');
    await screen.findByTestId('list-top');
    await screen.findByTestId('opportunity-card');
    await user.click(screen.getByTestId('list-excluded-on'));
    await waitFor(() => expect(screen.queryByTestId('list-top')).not.toBeInTheDocument());
    await waitFor(() => expect(listCalls().at(-1)?.[3]).toMatchObject({ opinion: 'NOT_TARGET' }));
    expect(topCalls()).toHaveLength(1);
  });

  it('Given 맨 위 3곳이 보인다 When 회사 이름으로 검색했다가 [검색 지우기]를 누른다 Then 검색 중에는 칸이 없고, 지우면 다시 읽어 보인다', async () => {
    const user = userEvent.setup();
    serve(
      () => Promise.resolve(reply(TOP_THREE)),
      () => Promise.resolve(listReply()),
    );
    renderPage();
    await screen.findByTestId('list-top');
    await user.type(screen.getByTestId('list-search-input'), 'A정밀');
    await user.click(screen.getByTestId('list-search-button'));
    await waitFor(() => expect(screen.queryByTestId('list-top')).not.toBeInTheDocument());
    expect(topCalls()).toHaveLength(1);
    await user.click(await screen.findByTestId('list-search-clear'));
    expect(await screen.findByTestId('list-top')).toBeInTheDocument();
    expect(topCalls()).toHaveLength(2);
  });

  it('Given 맨 위 3곳을 못 읽는다 When 거래처 후보를 연다 Then 오류를 띄우지 않고 그 칸만 안 보이며 목록은 그대로 쓴다', async () => {
    serve(
      () =>
        Promise.reject(
          new ApiError(500, {
            message: '문제',
            nextAction: '다시',
            ref: 'r-top',
            kind: 'INTERNAL_ERROR',
          }),
        ),
      () => Promise.resolve(listReply()),
    );
    renderPage();
    expect(await screen.findByTestId('opportunity-card')).toBeInTheDocument();
    await waitFor(() => expect(topCalls()).toHaveLength(1));
    expect(screen.queryByTestId('list-top')).not.toBeInTheDocument();
    expect(screen.queryByText('먼저 볼 후보')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // 제목 바로 아래가 목록 칸이다(빈 자리가 남지 않는다).
    expect(screen.getByRole('heading', { level: 1 }).closest('header')?.nextElementSibling).toBe(
      screen.getByTestId('list-panel'),
    );
  });

  it('Given 추천할 후보가 0곳이다 When 거래처 후보를 연다 Then 빈 카드 없이 그 칸만 안 보인다', async () => {
    serve(
      () => Promise.resolve(reply([])),
      () => Promise.resolve(listReply()),
    );
    renderPage();
    expect(await screen.findByTestId('opportunity-card')).toBeInTheDocument();
    await waitFor(() => expect(topCalls()).toHaveLength(1));
    expect(screen.queryByTestId('list-top')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Given 맨 위 3곳은 읽었는데 목록을 못 읽는다 When 거래처 후보를 연다 Then 목록 자리에만 오류와 [다시 시도]가 보이고 맨 위 카드는 그대로다', async () => {
    serve(
      () => Promise.resolve(reply(TOP_THREE)),
      () =>
        Promise.reject(
          new ApiError(500, {
            message: '목록을 가져오는 중 문제가 생겼습니다.',
            nextAction: '잠시 뒤 다시 시도해 주세요.',
            ref: 'r-list',
            kind: 'INTERNAL_ERROR',
          }),
        ),
    );
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(states.listError);
    const top = await screen.findByTestId('list-top');
    expect(within(top).getAllByTestId('list-top-card')).toHaveLength(3);
    expect(top).not.toContainElement(alert);
  });

  it('Given 관심 기업 화면이다 When 화면이 열린다 Then "먼저 볼 후보"는 없고 그 요청도 보내지 않는다', async () => {
    serve(
      () => Promise.resolve(reply(TOP_THREE)),
      () => Promise.resolve(listReply()),
    );
    renderPage('/bookmarks', 'bookmarks');
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(0));
    await screen.findByTestId('list-panel');
    expect(topCalls()).toHaveLength(0);
    expect(screen.queryByTestId('list-top')).not.toBeInTheDocument();
  });

  describe('[관심]을 누른 회사는 바로 뺀다 (#1036)', () => {
    const NEXT = topCard('opp-n', 'N정공(가상) · 샤프트');
    /** 목록의 첫 줄이 맨 위 01번과 같은 회사다. */
    const listWithTop = () =>
      reply([{ ...apjeong, oppId: 'opp-k', title: 'K산업(가상) · 볼트' }], {
        processCounts: TABS,
      });
    const saved = (active: boolean, version: number) =>
      ({ data: { active, version, source: 'MANUAL' }, meta: {} }) as unknown as Awaited<
        ReturnType<typeof putBookmark>
      >;
    const topNames = () =>
      within(screen.getByTestId('list-top'))
        .getAllByTestId('list-top-name')
        .map((el) => el.textContent);

    it('Given 목록의 한 줄이 맨 위 01번 회사다 When 그 줄의 [관심]을 누른다 Then 그 회사가 맨 위에서 바로 빠지고, 다시 읽은 답이 오면 다음 후보로 3곳이 찬다', async () => {
      const user = userEvent.setup();
      let answer: (value: ListReply) => void = () => {};
      const tops = [
        () => Promise.resolve(reply(TOP_THREE)),
        () => new Promise<ListReply>((resolve) => (answer = resolve)),
      ];
      serve(
        () => (tops.shift() ?? (() => Promise.resolve(reply([]))))(),
        () => Promise.resolve(listWithTop()),
      );
      mockedPut.mockResolvedValue(saved(true, 1));
      renderPage();
      await screen.findByTestId('list-top');
      expect(topNames()).toEqual(['K산업(가상)', 'V기공(가상)', 'AD산업(가상)']);

      const row = await screen.findByTestId('opportunity-card');
      await user.click(within(row).getByTestId('bookmark-button'));
      await waitFor(() => expect(topCalls()).toHaveLength(2));
      expect(mockedPut).toHaveBeenCalledWith(
        'opp-k',
        expect.objectContaining({ active: true }),
        'park-lee',
      );
      // 다시 읽은 답이 아직 안 왔는데도 K산업은 없다. 번호는 01 · 02로 당겨진다.
      expect(topNames()).toEqual(['V기공(가상)', 'AD산업(가상)']);
      expect(screen.getByTestId('list-top')).toHaveTextContent('거래처 후보 추천 순 맨 위 2곳');
      expect(topCalls()[1][3]).toEqual({ sort: 'contact', hideBookmarked: 'true' });

      answer(reply([TOP_THREE[1], TOP_THREE[2], NEXT]));
      await waitFor(() =>
        expect(topNames()).toEqual(['V기공(가상)', 'AD산업(가상)', 'N정공(가상)']),
      );
      // 목록은 이 일로 다시 부르지 않는다(지금처럼 그 줄만 화면에서 뺀다).
      expect(listCalls()).toHaveLength(1);
    });

    it('Given 다시 읽기가 실패한다 When [관심]을 누른다 Then 남은 2곳은 그대로 보이고 오류를 띄우지 않는다', async () => {
      const user = userEvent.setup();
      const tops = [
        () => Promise.resolve(reply(TOP_THREE)),
        () =>
          Promise.reject(
            new ApiError(500, {
              message: '문제',
              nextAction: '다시',
              ref: 'r-top-again',
              kind: 'INTERNAL_ERROR',
            }),
          ),
      ];
      serve(
        () => (tops.shift() ?? (() => Promise.resolve(reply([]))))(),
        () => Promise.resolve(listWithTop()),
      );
      mockedPut.mockResolvedValue(saved(true, 1));
      renderPage();
      await screen.findByTestId('list-top');
      const row = await screen.findByTestId('opportunity-card');
      await user.click(within(row).getByTestId('bookmark-button'));
      await waitFor(() => expect(topCalls()).toHaveLength(2));
      await waitFor(() => expect(topNames()).toEqual(['V기공(가상)', 'AD산업(가상)']));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('Given [관심] 저장을 서버가 거부한다 When [관심]을 누른다 Then 맨 위 3곳은 그대로이고 다시 읽지 않는다', async () => {
      const user = userEvent.setup();
      serve(
        () => Promise.resolve(reply(TOP_THREE)),
        () => Promise.resolve(listWithTop()),
      );
      mockedPut.mockRejectedValue(
        new ApiError(500, {
          message: '저장하지 못했습니다.',
          nextAction: '다시 시도해 주세요.',
          ref: 'r-put',
          kind: 'INTERNAL_ERROR',
        }),
      );
      renderPage();
      await screen.findByTestId('list-top');
      const row = await screen.findByTestId('opportunity-card');
      await user.click(within(row).getByTestId('bookmark-button'));
      await waitFor(() => expect(mockedPut).toHaveBeenCalledTimes(1));
      await within(row).findByTestId('bookmark-error');
      expect(topNames()).toEqual(['K산업(가상)', 'V기공(가상)', 'AD산업(가상)']);
      expect(topCalls()).toHaveLength(1);
    });

    it('Given 관심 기업 함께 보기에서 [관심]을 눌렀다 When 같은 줄의 [관심]을 다시 눌러 푼다 Then 맨 위 칸을 다시 읽어 그 회사가 돌아온다', async () => {
      const user = userEvent.setup();
      const tops = [
        () => Promise.resolve(reply(TOP_THREE)),
        () => Promise.resolve(reply([TOP_THREE[1], TOP_THREE[2], NEXT])),
        () => Promise.resolve(reply(TOP_THREE)),
      ];
      serve(
        () => (tops.shift() ?? (() => Promise.resolve(reply([]))))(),
        () => Promise.resolve(listWithTop()),
      );
      mockedPut.mockResolvedValueOnce(saved(true, 1)).mockResolvedValueOnce(saved(false, 2));
      renderPage('/opportunities?process=ANODIZING&withBookmarked=true');
      await screen.findByTestId('list-top');
      const row = await screen.findByTestId('opportunity-card');
      await user.click(within(row).getByTestId('bookmark-button'));
      await waitFor(() =>
        expect(topNames()).toEqual(['V기공(가상)', 'AD산업(가상)', 'N정공(가상)']),
      );
      // 함께 보기라 그 줄은 목록에 남아 있다. 다시 눌러 관심을 푼다.
      await user.click(
        within(screen.getByTestId('opportunity-card')).getByTestId('bookmark-button'),
      );
      await waitFor(() => expect(mockedPut).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(topCalls()).toHaveLength(3));
      await waitFor(() =>
        expect(topNames()).toEqual(['K산업(가상)', 'V기공(가상)', 'AD산업(가상)']),
      );
    });
  });
});
