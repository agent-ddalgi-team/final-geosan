// #1025 영업 홈 영업 실적 숫자 네 칸(DealTiles)과 그 값을 읽는 훅(useDealNumbers).
// 요청 함수만 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 이름·금액은 모두 가상이다.
// 네 칸의 숫자 · 풀이, 판단 보류가 있을 때의 풀이, [영업 분석에서 자세히 →], 읽는 중 · 못 읽었을 때 아무것도 안 그리기,
// 금액이 바뀌었다는 알림이 오면 다시 읽기를 본다.
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DealTiles from '../DealTiles';
import { estimatesByOpp, useDealNumbers } from '../useDealNumbers';
import { DEAL_ESTIMATE_CHANGED_EVENT, getDealNumbers } from '../../../api/dealEstimates';
import type { DealNumbers } from '../../../api/dealEstimates';
import { dealNumbersTexts as t } from '../../../labels/ko';
import { DEAL_NUMBERS_SAMPLE, dealNumbersWith } from '../../../test/dealNumbersSample';

vi.mock('../../../api/dealEstimates', async (original) => ({
  ...(await original<typeof import('../../../api/dealEstimates')>()),
  getDealNumbers: vi.fn(),
}));
const mockedGet = vi.mocked(getDealNumbers);

function reply(data: unknown) {
  return { data, meta: {} } as Awaited<ReturnType<typeof getDealNumbers>>;
}

function renderTiles(data: DealNumbers | null) {
  return render(
    <MemoryRouter>
      <DealTiles data={data} />
    </MemoryRouter>,
  );
}

/** 영업 홈처럼: 훅이 읽은 값을 숫자 칸과 "표의 열이 쓸 값"으로 나눠 준다. */
function Home({ reloadKey = 0 }: { reloadKey?: number }) {
  const data = useDealNumbers(reloadKey);
  const estimates = estimatesByOpp(data);
  return (
    <>
      <DealTiles data={data} />
      <output data-testid="estimates">{estimates ? JSON.stringify(estimates) : '없음'}</output>
    </>
  );
}

function renderHome() {
  return render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  );
}

function tile(id: string): HTMLElement {
  return screen.getByTestId(`deal-tile-home-${id}`);
}

afterEach(() => vi.clearAllMocks());

describe('영업 홈 › 영업 실적 숫자 네 칸 (#1025)', () => {
  it('네 칸에 이번 달 새 영업기회 · 진행 중 예상 매출 · 기대 매출 · 기대 이익이 서버가 준 값 그대로 보인다', () => {
    renderTiles(
      dealNumbersWith({ pipeline: { ...DEAL_NUMBERS_SAMPLE.pipeline, heldOutCount: 0 } }),
    );
    expect(screen.getByRole('region', { name: t.homeLabel })).toBe(
      screen.getByTestId('dashboard-deal-tiles'),
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(tile('new')).toHaveTextContent(
      '이번 달 새 영업기회4건지난달 2건 · 수요 확인까지 간 회사',
    );
    expect(tile('new')).toHaveAttribute('data-accent', 'true');
    expect(tile('revenue')).toHaveTextContent('진행 중 예상 매출6.5억12곳 가운데 9곳이 적음');
    expect(tile('revenue')).not.toHaveAttribute('data-accent');
    expect(tile('expected-revenue')).toHaveTextContent('기대 매출1.9억예상 매출 × 단계별 성사율');
    expect(tile('expected-profit')).toHaveTextContent('기대 이익3,646만(매출 − 원가) × 성사율');
  });

  it('Given 성사율을 못 낸(판단 보류) 단계의 회사가 있을 때 Then 기대 매출 칸 풀이가 "판단 보류 n곳은 빼고"로 바뀐다', () => {
    renderTiles(DEAL_NUMBERS_SAMPLE);
    expect(tile('expected-revenue')).toHaveTextContent('기대 매출1.9억성사율 산정 보류 2개사 제외');
  });

  it('칸은 눌리지 않고, 줄 끝의 [영업 분석에서 자세히 →]만 영업 분석으로 간다', () => {
    renderTiles(DEAL_NUMBERS_SAMPLE);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('영업 분석에서 자세히 →');
    expect(links[0]).toHaveAttribute('href', '/sales-analysis');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    // 링크는 숫자 칸 묶음 뒤(줄 끝)에 있다.
    const list = screen.getByRole('list');
    expect(list.compareDocumentPosition(links[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 좁으면 칸이 다음 줄로 내려간다.
    expect(list.style.gridTemplateColumns).toContain('auto-fit');
  });

  it('값이 없으면(읽는 중 · 못 읽음) 아무것도 그리지 않는다', () => {
    const { container } = renderTiles(null);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('영업 홈 › 영업 실적 숫자 읽기 (#1025 useDealNumbers)', () => {
  it('Given 읽는 중 Then 숫자 칸도 표의 열 값도 없다 · When 응답이 오면 Then 기간 없이 한 번 읽은 값으로 둘 다 채운다', async () => {
    let resolve: (value: Awaited<ReturnType<typeof getDealNumbers>>) => void = () => {};
    mockedGet.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    renderHome();
    expect(screen.queryByTestId('dashboard-deal-tiles')).not.toBeInTheDocument();
    expect(screen.getByTestId('estimates')).toHaveTextContent('없음');

    await act(async () => resolve(reply(DEAL_NUMBERS_SAMPLE)));
    expect(await screen.findByTestId('dashboard-deal-tiles')).toBeVisible();
    expect(screen.getByTestId('estimates')).toHaveTextContent('{"opp-k":8000,"opp-r":5000}');
    expect(mockedGet).toHaveBeenCalledTimes(1);
    // 기간을 넘기지 않는다(영업 홈은 늘 지금 기준).
    expect(mockedGet.mock.calls[0][1]).toBeUndefined();
  });

  it('Given 읽기 실패 Then 오류를 띄우지 않고 숫자 칸 · 열 값만 없다(숫자를 지어내지 않는다)', async () => {
    mockedGet.mockRejectedValueOnce(new Error('서버 오류'));
    const { container } = renderHome();
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(screen.queryByTestId('dashboard-deal-tiles')).not.toBeInTheDocument();
    expect(screen.getByTestId('estimates')).toHaveTextContent('없음');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent('불러오지 못했습니다');
  });

  it('모양이 다른 응답(옛 서버)은 성공으로 치지 않는다', async () => {
    mockedGet.mockResolvedValueOnce(reply({ asOf: '2026-11-30' }));
    renderHome();
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(screen.queryByTestId('dashboard-deal-tiles')).not.toBeInTheDocument();
    expect(screen.getByTestId('estimates')).toHaveTextContent('없음');
  });

  it('When 금액을 적었다는 알림이 창에 오면 Then 다시 읽어 새 값으로 바꾸고, 읽는 동안에는 앞의 값이 그대로 보인다', async () => {
    mockedGet.mockResolvedValueOnce(reply(DEAL_NUMBERS_SAMPLE));
    renderHome();
    await screen.findByTestId('dashboard-deal-tiles');
    expect(tile('revenue')).toHaveTextContent('6.5억');

    let resolve: (value: Awaited<ReturnType<typeof getDealNumbers>>) => void = () => {};
    mockedGet.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    act(() => {
      window.dispatchEvent(new Event(DEAL_ESTIMATE_CHANGED_EVENT));
    });
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2));
    // 다시 읽는 동안: 앞의 값 그대로(칸 · 열이 깜박이지 않는다).
    expect(tile('revenue')).toHaveTextContent('6.5억');

    await act(async () =>
      resolve(
        reply(
          dealNumbersWith({
            pipeline: { ...DEAL_NUMBERS_SAMPLE.pipeline, filledCount: 10, revenueManwon: 73000 },
            estimates: [...DEAL_NUMBERS_SAMPLE.estimates, { oppId: 'opp-g', revenueManwon: 8000 }],
          }),
        ),
      ),
    );
    await waitFor(() => expect(tile('revenue')).toHaveTextContent('7.3억'));
    expect(tile('revenue')).toHaveTextContent('12곳 가운데 10곳이 적음');
    expect(screen.getByTestId('estimates')).toHaveTextContent('"opp-g":8000');
  });

  it('Given 값을 보이는 중 When 다시 읽기가 실패하면 Then 앞의 값을 지우고 칸을 숨긴다(낡은 숫자를 남기지 않는다)', async () => {
    mockedGet.mockResolvedValueOnce(reply(DEAL_NUMBERS_SAMPLE));
    renderHome();
    await screen.findByTestId('dashboard-deal-tiles');
    mockedGet.mockRejectedValueOnce(new Error('서버 오류'));
    act(() => {
      window.dispatchEvent(new Event(DEAL_ESTIMATE_CHANGED_EVENT));
    });
    await waitFor(() =>
      expect(screen.queryByTestId('dashboard-deal-tiles')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('estimates')).toHaveTextContent('없음');
  });

  it('When 영업 홈이 다시 읽으면(reloadKey가 바뀌면) Then 같이 다시 읽고, 화면을 떠난 뒤의 알림에는 읽지 않는다', async () => {
    mockedGet.mockResolvedValue(reply(DEAL_NUMBERS_SAMPLE));
    const view = render(
      <MemoryRouter>
        <Home reloadKey={0} />
      </MemoryRouter>,
    );
    await screen.findByTestId('dashboard-deal-tiles');
    expect(mockedGet).toHaveBeenCalledTimes(1);
    view.rerender(
      <MemoryRouter>
        <Home reloadKey={1} />
      </MemoryRouter>,
    );
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2));
    view.unmount();
    window.dispatchEvent(new Event(DEAL_ESTIMATE_CHANGED_EVENT));
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it('estimatesByOpp: 값이 없으면 null, 있으면 회사 번호 → 금액', () => {
    expect(estimatesByOpp(null)).toBeNull();
    expect(estimatesByOpp(DEAL_NUMBERS_SAMPLE)).toEqual({ 'opp-k': 8000, 'opp-r': 5000 });
    expect(estimatesByOpp(dealNumbersWith({ estimates: [] }))).toEqual({});
  });
});
