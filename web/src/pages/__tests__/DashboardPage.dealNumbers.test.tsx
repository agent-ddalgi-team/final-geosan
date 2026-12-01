// 영업 홈 › 영업 실적 숫자(#1025, PM 결정 2026-11-30): 진행 중인 회사 카드 바로 위 숫자 네 칸과 표의 "예상 연 매출" 열.
// 둘이 한 번 읽은 같은 응답을 쓰는지, 못 읽으면 그 칸 · 그 열만 없고 나머지는 그대로인지, 금액이 바뀌었다는 알림 ·
// 영업 홈 다시 읽기에 따라 다시 읽는지를 본다.
// getDashboard · getDealNumbers는 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 이름·금액은 모두 가상이다.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardPage from '../DashboardPage';
import { SCHEDULE_CHANGED_EVENT } from '../../api/assistant';
import { getDashboard } from '../../api/dashboard';
import { DEAL_ESTIMATE_CHANGED_EVENT, getDealNumbers } from '../../api/dealEstimates';
import type { Dashboard } from '../../api/dashboardTypes';
import type { DealNumbers } from '../../api/dealEstimates';
import { FrameContext } from '../../components/frame/FrameContext';
import { DEAL_NUMBERS_SAMPLE, dealNumbersWith } from '../../test/dealNumbersSample';
import dashboardFixture from '../../test/fixtures/dashboard.json';

vi.mock('../../api/dashboard', () => ({ getDashboard: vi.fn() }));
vi.mock('../../api/dealEstimates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/dealEstimates')>()),
  getDealNumbers: vi.fn(),
}));
// 이 시험의 관심사가 아닌 칸(지도 · 월별 추세 · 먼저 볼 후보 · 오늘 메모)은 응답이 오지 않게 막아 둔다.
vi.mock('../../api/dashboardMap', () => ({ getDashboardMap: vi.fn(() => new Promise(() => {})) }));
vi.mock('../../api/salesAnalysis', () => ({
  getSalesAnalysis: vi.fn(() => new Promise(() => {})),
}));
vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  getOpportunities: vi.fn(() => new Promise(() => {})),
  getSalesQuestions: vi.fn(() => new Promise(() => {})),
}));
vi.mock('../../api/dayMemos', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/dayMemos')>()),
  getDayMemos: vi.fn(() => new Promise(() => {})),
}));

const mockedDashboard = vi.mocked(getDashboard);
const mockedDeal = vi.mocked(getDealNumbers);

const company = (oppId: string, customerName: string) => ({
  oppId,
  customerName,
  lastContactAt: '2026-11-03',
  nextScheduleAt: null,
  nextScheduleNote: null,
  stalled: false,
});
const HOME: Dashboard = {
  ...(dashboardFixture.data as unknown as Dashboard),
  progressCompanies: {
    IN_CONTACT: [company('opp-k', 'K산업(가상)'), company('opp-g', 'G정공(가상)')],
    QUOTE_SAMPLE: [company('opp-r', 'R테크(가상)')],
  },
};

function dealReply(data: DealNumbers = DEAL_NUMBERS_SAMPLE) {
  return { data, meta: {} } as Awaited<ReturnType<typeof getDealNumbers>>;
}

function renderPage() {
  mockedDashboard.mockResolvedValue({
    data: HOME,
    meta: { hasVirtualData: true, datasetKind: 'VIRTUAL_REVIEWED' },
  });
  return render(
    <MemoryRouter initialEntries={['/']}>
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
        <DashboardPage />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

function estimateCell(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr') as HTMLElement;
  return within(row).getByTestId('dashboard-progress-estimate');
}

describe('영업 홈 › 영업 실적 숫자 네 칸과 표의 예상 연 매출 열 (#1025)', () => {
  beforeEach(() => {
    mockedDashboard.mockReset();
    mockedDeal.mockReset();
  });

  it('Given 영업 실적 숫자 응답 When 영업 홈을 열면 Then 숫자 네 칸이 "오늘 할 일 | 전달 사항" 줄과 진행 중인 회사 카드 사이(카드 바로 위)에 보인다', async () => {
    mockedDeal.mockResolvedValue(dealReply());
    renderPage();
    const tiles = await screen.findByTestId('dashboard-deal-tiles');
    const table = screen.getByTestId('dashboard-progress-table');
    const work = screen.getByTestId('dashboard-row-work');
    expect(work.nextElementSibling).toBe(tiles);
    expect(tiles.nextElementSibling).toBe(table);
    expect(table.nextElementSibling).toBe(screen.getByTestId('dashboard-row-out'));
    expect(within(tiles).getByTestId('deal-tile-home-new')).toHaveTextContent(
      '이번 달 새 영업기회4건지난달 2건 · 수요 확인까지 간 회사',
    );
    expect(within(tiles).getByTestId('deal-tile-home-revenue')).toHaveTextContent(
      '진행 중 예상 매출6.5억12곳 가운데 9곳이 적음',
    );
    expect(within(tiles).getByTestId('deal-tile-home-expected-revenue')).toHaveTextContent(
      '기대 매출1.9억성사율 산정 보류 2개사 제외',
    );
    expect(within(tiles).getByTestId('deal-tile-home-expected-profit')).toHaveTextContent(
      '기대 이익3,646만(매출 − 원가) × 성사율',
    );
    expect(within(tiles).getByRole('link', { name: '영업 분석에서 자세히 →' })).toHaveAttribute(
      'href',
      '/sales-analysis',
    );
  });

  it('표의 "예상 연 매출" 열은 숫자 칸과 같은 응답을 쓴다: 요청은 한 번, 적은 회사는 금액, 안 적은 회사는 "없음" + [적기 →]', async () => {
    mockedDeal.mockResolvedValue(dealReply());
    renderPage();
    await screen.findByTestId('dashboard-deal-tiles');
    expect(
      within(screen.getByTestId('dashboard-progress-table'))
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정', '예상 연 매출']);
    expect(estimateCell('K산업(가상)').textContent).toBe('8,000만');
    expect(estimateCell('R테크(가상)').textContent).toBe('5,000만');
    expect(estimateCell('G정공(가상)').textContent).toBe('없음 적기 →');
    expect(within(estimateCell('G정공(가상)')).getByRole('link')).toHaveAttribute(
      'href',
      '/opportunities/opp-g#deal-estimate',
    );
    expect(mockedDeal).toHaveBeenCalledTimes(1);
    // 기간 없이 읽는다.
    expect(mockedDeal.mock.calls[0][1]).toBeUndefined();
  });

  it('Given 영업 실적 숫자를 못 읽음 Then 숫자 칸과 그 열만 없고, 진행 중인 회사 표는 전과 같은 다섯 칸으로 보이며 화면에 오류가 뜨지 않는다', async () => {
    mockedDeal.mockRejectedValue(new Error('서버 오류'));
    renderPage();
    const table = await screen.findByTestId('dashboard-progress-table');
    await waitFor(() => expect(mockedDeal).toHaveBeenCalledTimes(1));
    await act(async () => {});
    expect(screen.queryByTestId('dashboard-deal-tiles')).not.toBeInTheDocument();
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정']);
    expect(screen.queryByTestId('dashboard-progress-estimate')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(3);
    expect(screen.queryByTestId('five-states-error')).not.toBeInTheDocument();
    // 오늘 할 일 줄 바로 아래가 전처럼 진행 중인 회사 카드다.
    expect(screen.getByTestId('dashboard-row-work').nextElementSibling).toBe(table);
  });

  it('Given 아직 읽는 중 Then 숫자 칸과 그 열 없이 나머지 영업 홈이 먼저 보인다', async () => {
    mockedDeal.mockReturnValue(new Promise(() => {}));
    renderPage();
    const table = await screen.findByTestId('dashboard-progress-table');
    expect(screen.queryByTestId('dashboard-deal-tiles')).not.toBeInTheDocument();
    expect(within(table).queryByTestId('dashboard-progress-estimate-head')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(3);
  });

  it('When 금액을 적었다는 알림이 오면 Then 다시 읽어 숫자 칸과 표의 열이 함께 바뀐다(영업 홈 집계는 다시 읽지 않는다)', async () => {
    mockedDeal.mockResolvedValueOnce(dealReply());
    renderPage();
    await screen.findByTestId('dashboard-deal-tiles');
    expect(estimateCell('G정공(가상)').textContent).toBe('없음 적기 →');
    mockedDeal.mockResolvedValueOnce(
      dealReply(
        dealNumbersWith({
          pipeline: { ...DEAL_NUMBERS_SAMPLE.pipeline, filledCount: 10, revenueManwon: 73000 },
          estimates: [...DEAL_NUMBERS_SAMPLE.estimates, { oppId: 'opp-g', revenueManwon: 8000 }],
        }),
      ),
    );
    act(() => {
      window.dispatchEvent(new Event(DEAL_ESTIMATE_CHANGED_EVENT));
    });
    await waitFor(() => expect(estimateCell('G정공(가상)').textContent).toBe('8,000만'));
    expect(screen.getByTestId('deal-tile-home-revenue')).toHaveTextContent(
      '진행 중 예상 매출7.3억12곳 가운데 10곳이 적음',
    );
    expect(mockedDeal).toHaveBeenCalledTimes(2);
    expect(mockedDashboard).toHaveBeenCalledTimes(1);
  });

  it('When 일정이 바뀌어 영업 홈을 다시 읽으면 Then 영업 실적 숫자도 같이 다시 읽는다', async () => {
    mockedDeal.mockResolvedValue(dealReply());
    renderPage();
    await screen.findByTestId('dashboard-deal-tiles');
    expect(mockedDeal).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event(SCHEDULE_CHANGED_EVENT));
    });
    await waitFor(() => expect(mockedDashboard).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mockedDeal).toHaveBeenCalledTimes(2));
    // 다시 읽은 뒤에도 칸과 열이 보인다.
    expect(await screen.findByTestId('dashboard-deal-tiles')).toBeVisible();
    expect(estimateCell('K산업(가상)').textContent).toBe('8,000만');
  });
});
