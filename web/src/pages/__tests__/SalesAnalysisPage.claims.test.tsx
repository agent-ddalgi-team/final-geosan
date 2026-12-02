// 영업 분석 화면 › "클레임이 있었던 거래처"(#1002): 상대 반응 카드 바로 아래 자리, 기간을 바꾸면 카드와 같은 응답으로
// 함께 바뀌는지, 반응 창구 요청이 늘지 않는지(기간마다 한 번)를 본다.
// 서버(fetch)만 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 이름·숫자는 모두 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SalesAnalysisPage from '../SalesAnalysisPage';
import type { SalesReactions } from '../../api/salesAnalysis';
import { SAMPLE } from '../../test/analysisSample';
import { CLAIM_SAMPLE, claimSampleOfCompanies } from '../../test/claimSample';
import { REACTION_QUESTIONS, REACTION_SAMPLE } from '../../test/reactionSample';
import { todayKst } from '../../utils/time';

/** 기간 없이 물으면 whole, 기간을 붙여 물으면 inPeriod를 돌려주는 가짜 서버. 반응 창구로 온 요청 주소를 모은다. */
function installFetch(whole: SalesReactions, inPeriod: SalesReactions) {
  const reactionPaths: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = String(url).replace('/api/v1', '');
      const [route, search] = path.split('?');
      if (route === '/sales-analysis') {
        const query = new URLSearchParams(search ?? '');
        const from = query.get('from');
        const to = query.get('to');
        const data = {
          ...SAMPLE,
          basis: { ...SAMPLE.basis, from, to: from || to ? (to ?? todayKst()) : null },
        };
        return new Response(JSON.stringify({ data, meta: {} }));
      }
      if (route === '/sales-analysis/reactions') {
        reactionPaths.push(path);
        return new Response(JSON.stringify({ data: search ? inPeriod : whole, meta: {} }));
      }
      if (route === '/sales-questions') {
        return new Response(JSON.stringify({ data: REACTION_QUESTIONS, meta: {} }));
      }
      if (route === '/dashboard') {
        return new Response(
          JSON.stringify({
            data: { counts: {}, schedule: [], recentActivity: [], asOf: SAMPLE.asOf },
            meta: {},
          }),
        );
      }
      // 이 시험이 보지 않는 다른 카드(기록에서 배우기 · AI 분석 피드백 등)의 요청은 실패로 둔다.
      throw new Error(`예상하지 못한 요청: ${path}`);
    }),
  );
  return reactionPaths;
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

async function pickThisMonth() {
  await userEvent.click(screen.getByTestId('period-picker-button'));
  await userEvent.click(screen.getByTestId('period-preset-THIS_MONTH'));
  await screen.findByTestId('analysis-period-rule');
}

describe('영업 분석 화면 › 클레임이 있었던 거래처 (#1002)', () => {
  beforeEach(() => vi.stubEnv('VITE_USE_FIXTURES', '0'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('Given 클레임 4건 · 3곳 When 화면을 열면 Then 구역은 접힌 참고 자료 안에 있고 반응 창구는 한 번만 불렀다', async () => {
    const reactionPaths = installFetch(CLAIM_SAMPLE, CLAIM_SAMPLE);
    renderAt('/sales-analysis');
    const list = await screen.findByTestId('claim-list');
    expect(within(list).getByTestId('claim-list-summary')).toHaveTextContent(
      /^기간 안 클레임 4건 · 3곳$/,
    );
    const card = screen.getByTestId('reaction-card');
    const reference = screen.getByTestId('analysis-reference');
    const learning = screen.getByTestId('analysis-learning');
    expect(reference).toContainElement(list);
    expect(card.compareDocumentPosition(reference) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list.compareDocumentPosition(learning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(list).not.toBeVisible();
    await userEvent.click(within(reference).getByText('참고 자료 보기'));
    expect(list).toBeVisible();
    // 카드와 구역이 같은 응답을 쓴다(구역 때문에 요청이 하나 더 나가지 않는다).
    expect(reactionPaths).toEqual(['/sales-analysis/reactions']);
  });

  it('Given 기간 없이 연 화면 When [이번 달]을 고르면 Then 카드와 구역이 그 기간의 같은 응답으로 함께 바뀌고 반응 창구는 기간마다 한 번씩만 불렀다', async () => {
    const reactionPaths = installFetch(CLAIM_SAMPLE, claimSampleOfCompanies(2));
    renderAt('/sales-analysis');
    await screen.findByTestId('claim-list');
    expect(screen.getByTestId('reaction-basis')).toHaveTextContent('반응을 남긴 7건');
    expect(screen.getByTestId('claim-list-summary')).toHaveTextContent('기간 안 클레임 4건 · 3곳');
    // When
    await pickThisMonth();
    // Then
    const today = todayKst();
    const from = `${today.slice(0, 8)}01`;
    expect(await screen.findByText('기간 안 클레임 2건 · 2곳')).toBeInTheDocument();
    expect(screen.getByTestId('reaction-basis')).toHaveTextContent('반응을 남긴 2건');
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(2);
    expect(screen.queryByText('R테크(가상)')).not.toBeInTheDocument();
    expect(reactionPaths).toEqual([
      '/sales-analysis/reactions',
      `/sales-analysis/reactions?from=${from}&to=${today}`,
    ]);
  });

  it('Given 클레임이 있는 화면 When 클레임이 없는 기간을 고르면 Then 구역이 사라지고 카드는 그대로 보인다', async () => {
    const reactionPaths = installFetch(CLAIM_SAMPLE, REACTION_SAMPLE);
    renderAt('/sales-analysis');
    await screen.findByTestId('claim-list');
    // When
    await pickThisMonth();
    // Then
    expect(await screen.findByText(/반응을 남긴 34건/)).toBeInTheDocument();
    expect(screen.queryByTestId('claim-list')).not.toBeInTheDocument();
    expect(screen.getByTestId('reaction-pies')).toBeInTheDocument();
    expect(reactionPaths).toHaveLength(2);
  });

  it('Given [더 보기]를 펼친 화면 When 기간을 바꾸면 Then 새 기간의 구역은 다시 앞 8곳만 보인다', async () => {
    installFetch(claimSampleOfCompanies(10), claimSampleOfCompanies(9));
    renderAt('/sales-analysis');
    await screen.findByTestId('claim-list');
    await userEvent.click(screen.getByTestId('claim-list-more'));
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(10);
    // When
    await pickThisMonth();
    // Then
    expect(await screen.findByText('기간 안 클레임 9건 · 9곳')).toBeInTheDocument();
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(8);
    expect(screen.getByTestId('claim-list-more')).toHaveTextContent('더 보기 (1곳)');
  });
});
