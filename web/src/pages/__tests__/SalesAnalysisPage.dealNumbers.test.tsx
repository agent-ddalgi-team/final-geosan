// 영업 분석 화면 › 영업기회 · 예상 매출 카드(#1025): 숫자 카드 바로 아래 · 그림 위에 있는지, 기간 고르기와 같은 기간으로
// 읽는지, [지난 분석] 탭에서는 읽지 않는지, 이 카드를 못 읽어도 다른 표는 보이는지 본다.
// 서버(fetch)만 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 이름·금액은 모두 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SalesAnalysisPage from '../SalesAnalysisPage';
import { SAMPLE } from '../../test/analysisSample';
import { DEAL_NUMBERS_SAMPLE } from '../../test/dealNumbersSample';
import { todayKst } from '../../utils/time';

/** 기간을 붙여 물으면 기간 안 건수(9건 · 앞 기간 6건)를 채워 돌려주는 가짜 서버. 온 요청 주소를 모은다. */
function installFetch(deal: 'ok' | 'fail' = 'ok') {
  const paths: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = String(url).replace('/api/v1', '');
      paths.push(`${init?.method ?? 'GET'} ${path}`);
      const [route, search] = path.split('?');
      const query = new URLSearchParams(search ?? '');
      const from = query.get('from');
      const to = query.get('to');
      if (route === '/sales-analysis') {
        const data = {
          ...SAMPLE,
          basis: { ...SAMPLE.basis, from, to: from || to ? (to ?? todayKst()) : null },
        };
        return new Response(JSON.stringify({ data, meta: {} }));
      }
      if (route === '/deal-numbers') {
        if (deal === 'fail') {
          const error = { message: '잠시 뒤 다시 해 주세요.', nextAction: '다시 시도', ref: 'r7' };
          return new Response(JSON.stringify({ error }), { status: 500 });
        }
        const data = {
          ...DEAL_NUMBERS_SAMPLE,
          newOpportunities: {
            ...DEAL_NUMBERS_SAMPLE.newOpportunities,
            inPeriod: from || to ? 9 : null,
            previousPeriod: from && to ? 6 : null,
          },
        };
        return new Response(JSON.stringify({ data, meta: {} }));
      }
      if (route === '/dashboard') {
        return new Response(
          JSON.stringify({
            data: { counts: {}, schedule: [], recentActivity: [], asOf: SAMPLE.asOf },
            meta: {},
          }),
        );
      }
      // 이 시험이 보지 않는 다른 카드(상대 반응 · 기록에서 배우기 · AI 분석 피드백 등)의 요청은 실패로 둔다.
      throw new Error(`예상하지 못한 요청: ${path}`);
    }),
  );
  return paths;
}

function dealPaths(paths: string[]): string[] {
  return paths.filter((path) => path.includes('/deal-numbers'));
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/sales-analysis" element={<SalesAnalysisPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('영업 분석 화면 › 영업기회 · 예상 매출 카드 (#1025)', () => {
  beforeEach(() => vi.stubEnv('VITE_USE_FIXTURES', '0'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('Given 기간 없이 연 화면 Then 카드는 숫자 카드 바로 아래 · 그림 위에 있고, 기간 없이 한 번만 읽으며 저장 요청은 없다', async () => {
    const paths = installFetch();
    renderAt('/sales-analysis');
    await screen.findByTestId('deal-tiles');
    const card = screen.getByTestId('deal-numbers');
    const numbers = screen.getByTestId('analysis-number-cards');
    const charts = screen.getByTestId('analysis-charts');
    expect(numbers.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.compareDocumentPosition(charts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 숫자 카드와 이 카드 사이에 다른 칸이 끼지 않는다.
    expect(numbers.nextElementSibling).toBe(card);
    expect(within(card).getByTestId('deal-tile-new')).toHaveTextContent(
      '새 영업기회4건이번 달 · 지난달 2건',
    );
    expect(dealPaths(paths)).toEqual(['GET /deal-numbers']);
    expect(paths.every((path) => path.startsWith('GET '))).toBe(true);
  });

  it('Given 주소에 기간이 있을 때 Then 같은 기간으로 읽고 새 영업기회 칸이 기간 안 건수를 보인다', async () => {
    const paths = installFetch();
    renderAt('/sales-analysis?from=2026-10-01&to=2026-10-31');
    await screen.findByTestId('deal-tiles');
    expect(dealPaths(paths)).toEqual(['GET /deal-numbers?from=2026-10-01&to=2026-10-31']);
    expect(screen.getByTestId('deal-tile-new')).toHaveTextContent(
      '새 영업기회9건기간 안 · 앞 기간 6건',
    );
    // 금액 합계는 기간과 상관없이 지금 기준이다.
    expect(screen.getByTestId('deal-tile-revenue')).toHaveTextContent('6.5억');
  });

  it('Given 기간 없이 연 화면 When [이번 달]을 고르면 Then 이 카드도 그 기간으로 다시 읽는다', async () => {
    const paths = installFetch();
    renderAt('/sales-analysis');
    await screen.findByTestId('deal-tiles');
    await userEvent.click(screen.getByTestId('period-picker-button'));
    await userEvent.click(screen.getByTestId('period-preset-THIS_MONTH'));
    const today = todayKst();
    const from = `${today.slice(0, 8)}01`;
    expect(await screen.findByText('기간 안 · 앞 기간 6건')).toBeVisible();
    expect(dealPaths(paths)).toEqual([
      'GET /deal-numbers',
      `GET /deal-numbers?from=${from}&to=${today}`,
    ]);
  });

  it('Given [지난 분석] 탭으로 연 화면 Then 이 카드를 그리지도 읽지도 않는다', async () => {
    const paths = installFetch();
    renderAt('/sales-analysis?tab=past');
    expect(await screen.findByRole('tab', { name: '지난 분석' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByTestId('deal-numbers')).not.toBeInTheDocument();
    expect(dealPaths(paths)).toEqual([]);
  });

  it('Given 이 카드 읽기가 실패할 때 Then 카드 안에만 한 줄 안내와 [다시 읽기]가 뜨고 숫자 카드 · 그림 · 표는 그대로 보인다', async () => {
    installFetch('fail');
    renderAt('/sales-analysis');
    const error = await screen.findByTestId('deal-numbers-error');
    expect(error).toHaveTextContent('영업기회 · 예상 매출을 불러오지 못했습니다');
    expect(
      within(screen.getByTestId('deal-numbers')).getByRole('button', { name: '다시 읽기' }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('deal-tiles')).not.toBeInTheDocument();
    // 다른 표는 그대로다(화면 전체 오류로 바뀌지 않는다).
    expect(screen.queryByTestId('analysis-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('analysis-number-cards')).toBeInTheDocument();
    expect(screen.getByTestId('analysis-charts')).toBeInTheDocument();
    expect(screen.getByTestId('analysis-process-table')).toBeInTheDocument();
    expect(screen.getByTestId('analysis-company-table')).toBeInTheDocument();
  });
});
