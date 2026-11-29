// #1025 영업 분석 "영업기회 · 예상 매출" 카드. 요청 함수만 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다.
// 숫자 다섯 칸(기간을 골랐을 때 · 안 골랐을 때), 단계별 표와 합계, 판단 보류 줄과 안내, 금액을 안 적은 회사 링크,
// 보류 줄, 달마다 막대, 성사한 곳 상자, 빈 상태 · 읽는 중 · 읽기 실패와 [다시 읽기], 기간이 바뀌면 다시 읽는지를 본다.
// 회사 이름·금액은 모두 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import DealNumbersCard, { MISSING_SHOWN, heldRows, isEmptyDealNumbers } from '../DealNumbersCard';
import { getDealNumbers } from '../../../api/dealEstimates';
import type { DealNumbers } from '../../../api/dealEstimates';
import type { AnalysisPeriod } from '../../../api/salesAnalysis';
import { dealNumbersTexts as t } from '../../../labels/ko';
import { DEAL_NUMBERS_SAMPLE, dealNumbersWith } from '../../../test/dealNumbersSample';
import { dealNumbersTheme } from '../../../theme/tokens';

vi.mock('../../../api/dealEstimates', async (original) => ({
  ...(await original<typeof import('../../../api/dealEstimates')>()),
  getDealNumbers: vi.fn(),
}));
const mockedGet = vi.mocked(getDealNumbers);

const NO_PERIOD: AnalysisPeriod = { from: null, to: null };
const PERIOD: AnalysisPeriod = { from: '2026-09-01', to: '2026-11-30' };

function given(data: DealNumbers = DEAL_NUMBERS_SAMPLE) {
  mockedGet.mockResolvedValue({ data, meta: {} } as never);
}

function renderCard(period: AnalysisPeriod = NO_PERIOD) {
  return render(
    <MemoryRouter>
      <DealNumbersCard period={period} reloadKey={0} />
    </MemoryRouter>,
  );
}

function tile(id: string): HTMLElement {
  return screen.getByTestId(`deal-tile-${id}`);
}

function stepRow(name: string): HTMLElement {
  const row = screen
    .getAllByTestId('deal-step-row')
    .find((item) => within(item).getByRole('rowheader').textContent === name);
  if (!row) throw new Error(`표에 줄이 없음: ${name}`);
  return row;
}

function cellTexts(row: HTMLElement): string[] {
  return within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent ?? '');
}

describe('영업 분석 › 영업기회 · 예상 매출 카드 (#1025)', () => {
  afterEach(() => vi.clearAllMocks());

  it('Given 기간을 고르지 않았을 때 When 카드를 열면 Then 제목 · 풀이와 숫자 다섯 칸이 이번 달 기준으로 보인다', async () => {
    given();
    renderCard();
    const card = await screen.findByTestId('deal-numbers');
    await screen.findByTestId('deal-tiles');
    expect(
      within(card).getByRole('heading', { level: 2, name: '영업기회 · 예상 매출' }),
    ).toBeVisible();
    expect(screen.getByTestId('deal-numbers-hint')).toHaveTextContent(
      '기록과 담당자가 적은 금액만으로 계산 · AI 없음',
    );
    expect(tile('new')).toHaveTextContent('새 영업기회4건이번 달 · 지난달 2건');
    expect(tile('new')).toHaveAttribute('data-accent', 'true');
    expect(tile('revenue')).toHaveTextContent('예상 매출 (진행 중)6.5억9곳 · 3곳은 아직 없음');
    expect(tile('profit')).toHaveTextContent('예상 이익1.26억원가를 적은 7곳만');
    expect(tile('expected-revenue')).toHaveTextContent('기대 매출1.9억성사율을 곱한 값');
    expect(tile('expected-profit')).toHaveTextContent('기대 이익3,646만성사율을 곱한 값');
    expect(screen.getByTestId('deal-now-note')).toHaveTextContent(
      '예상 매출·기대값은 기간과 상관없이 지금 기준입니다',
    );
    // 기간 없이 한 번만 묻는다.
    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(mockedGet.mock.calls[0][1]).toEqual(NO_PERIOD);
  });

  it('Given 기간을 양끝 다 골랐을 때 Then 새 영업기회 칸이 기간 안 건수와 앞 기간 건수를 보인다', async () => {
    given(
      dealNumbersWith({
        newOpportunities: {
          ...DEAL_NUMBERS_SAMPLE.newOpportunities,
          inPeriod: 9,
          previousPeriod: 6,
        },
      }),
    );
    renderCard(PERIOD);
    await screen.findByTestId('deal-tiles');
    expect(tile('new')).toHaveTextContent('새 영업기회9건기간 안 · 앞 기간 6건');
    expect(mockedGet.mock.calls[0][1]).toEqual(PERIOD);
  });

  it('Given 기간의 한쪽 끝만 골라 앞 기간이 없을 때 Then "기간 안"만 보이고 앞 기간 건수는 지어내지 않는다', async () => {
    given(
      dealNumbersWith({
        newOpportunities: {
          ...DEAL_NUMBERS_SAMPLE.newOpportunities,
          inPeriod: 0,
          previousPeriod: null,
        },
      }),
    );
    renderCard({ from: '2026-09-01', to: null });
    await screen.findByTestId('deal-tiles');
    expect(within(tile('new')).getByTestId('deal-tile-value')).toHaveTextContent('0건');
    expect(within(tile('new')).getByTestId('deal-tile-sub').textContent).toBe('기간 안');
  });

  it('Given 진행 중인 회사가 모두 금액을 적었을 때 Then 예상 매출 칸에 "아직 없음" 말이 붙지 않는다', async () => {
    given(
      dealNumbersWith({
        pipeline: { ...DEAL_NUMBERS_SAMPLE.pipeline, filledCount: 12, missing: [] },
      }),
    );
    renderCard();
    await screen.findByTestId('deal-tiles');
    expect(within(tile('revenue')).getByTestId('deal-tile-sub').textContent).toBe('12곳');
    expect(screen.queryByTestId('deal-missing')).not.toBeInTheDocument();
  });

  it('단계별 표: 단계마다 한 줄과 합계 줄이 서버가 준 값 그대로 보이고, 열 머리 · 줄 머리가 표 머리로 읽힌다', async () => {
    given();
    renderCard();
    const table = await screen.findByTestId('deal-step-table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual([
      '지금 단계',
      '회사',
      '금액 적은 곳',
      '예상 매출',
      '예상 이익',
      '이 단계의 성사율',
      '기대 매출',
      '기대 이익',
    ]);
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((head) => head.textContent),
    ).toEqual(['연결됨', '수요 확인', '자료·견적', '방문·샘플', '합계']);
    expect(cellTexts(stepRow('연결됨'))).toEqual([
      '3곳',
      '1곳',
      '5,000만',
      '1,000만',
      '23% 22곳 중 5',
      '1,150만',
      '230만',
    ]);
    expect(cellTexts(stepRow('수요 확인'))).toEqual([
      '4곳',
      '3곳',
      '1.9억',
      '3,600만',
      '31% 13곳 중 4',
      '5,890만',
      '1,116만',
    ]);
    expect(cellTexts(stepRow('자료·견적'))).toEqual([
      '3곳',
      '3곳',
      '2.4억',
      '4,600만',
      '50% 10곳 중 5',
      '1.2억',
      '2,300만',
    ]);
    expect(cellTexts(screen.getByTestId('deal-step-total'))).toEqual([
      '12곳',
      '9곳',
      '6.5억',
      '1.26억',
      '',
      '1.9억',
      '3,646만',
    ]);
    expect(screen.getByTestId('deal-step-hint')).toHaveTextContent(
      '진행 중 12곳 · 금액은 회사마다 가장 최근에 적은 값',
    );
    // 좁은 본문에서는 표 안에서 옆으로 넘겨 본다(키보드로도).
    const scroll = screen.getByTestId('deal-step-scroll');
    expect(scroll.style.overflowX).toBe('auto');
    expect(scroll).toHaveAttribute('tabindex', '0');
    expect(scroll).toHaveAccessibleName(t.stepTableLabel);
  });

  it('좁은 본문에서도 깨지지 않는 배치: 숫자 칸은 줄을 채우며 다음 줄로 내려가고, 오른쪽 칸(달마다 · 성사한 곳)은 표 아래로 내려갈 수 있다', async () => {
    // 이 시험 환경(jsdom)은 화면을 그리지 않는다. 배치 값만 확인한다(실제 폭에서의 모습은 브라우저에서 따로 봤다).
    given();
    renderCard();
    const tiles = await screen.findByTestId('deal-tiles');
    expect(tiles.style.display).toBe('flex');
    expect(tiles.style.flexWrap).toBe('wrap');
    expect(within(tiles).getAllByRole('listitem')).toHaveLength(5);
    for (const item of within(tiles).getAllByRole('listitem')) {
      expect(item.style.flex).toBe(`1 1 ${dealNumbersTheme.tileWideBasis}px`);
      expect(item.style.minWidth).toBe('0');
    }
    const body = screen.getByTestId('deal-body');
    expect(body.style.flexWrap).toBe('wrap');
    expect(body).toContainElement(screen.getByTestId('deal-step-table'));
    const side = screen.getByTestId('deal-side');
    expect(body).toContainElement(side);
    expect(side).toContainElement(screen.getByTestId('deal-monthly'));
    expect(side).toContainElement(screen.getByTestId('deal-won'));
    // 표가 먼저, 오른쪽 칸이 그 뒤다.
    expect(
      screen.getByTestId('deal-step-table').compareDocumentPosition(side) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('Given 표본이 기준보다 적은 단계 Then 성사율 대신 "판단 보류 · 표본 6곳" 꼬리표와 기대값 "—"가 보이고, 빠진 금액을 알리는 안내가 뜬다', async () => {
    given();
    renderCard();
    await screen.findByTestId('deal-step-table');
    const row = stepRow('방문·샘플');
    expect(within(row).getByTestId('deal-step-held')).toHaveTextContent('판단 보류 · 표본 6곳');
    expect(within(row).getByTestId('deal-step-ratio')).not.toHaveTextContent('%');
    expect(within(row).getByTestId('deal-step-expected-revenue').textContent).toBe('—');
    expect(within(row).getByTestId('deal-step-expected-profit').textContent).toBe('—');
    expect(screen.getByTestId('deal-held-notice').textContent).toBe(
      '방문·샘플 2곳(예상 매출 1.7억)은 지난 기록이 10곳보다 적어 성사율을 믿기 어려워 기대 매출에 넣지 않았습니다.',
    );
  });

  it('Given 판단 보류로 빠진 금액이 없을 때 Then 안내를 그리지 않는다(금액을 안 적은 판단 보류 단계는 세지 않는다)', async () => {
    const rows = DEAL_NUMBERS_SAMPLE.pipeline.bySalesStep.map((row) =>
      row.step === 'VISIT_SAMPLE' ? { ...row, filledCount: 0, revenueManwon: 0 } : row,
    );
    expect(heldRows(rows)).toEqual([]);
    given(
      dealNumbersWith({
        pipeline: {
          ...DEAL_NUMBERS_SAMPLE.pipeline,
          bySalesStep: rows,
          heldOutCount: 0,
          heldOutRevenueManwon: 0,
        },
      }),
    );
    renderCard();
    await screen.findByTestId('deal-step-table');
    expect(screen.queryByTestId('deal-held-notice')).not.toBeInTheDocument();
    // 그래도 그 줄의 성사율은 판단 보류로 보인다.
    expect(within(stepRow('방문·샘플')).getByTestId('deal-step-held')).toBeVisible();
  });

  it('금액을 안 적은 진행 중 회사: 이름마다 그 회사 기업 상세의 "예상 거래" 칸으로 가는 링크다', async () => {
    given();
    renderCard();
    const line = await screen.findByTestId('deal-missing');
    expect(line.textContent).toBe(
      '금액을 안 적은 진행 중 회사 3곳: G정공(가상) · S금속(가상) · H테크(가상)',
    );
    const links = within(line).getAllByTestId('deal-missing-link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/opportunities/opp-g#deal-estimate',
      '/opportunities/opp-s#deal-estimate',
      '/opportunities/opp-h#deal-estimate',
    ]);
    expect(links[0]).toHaveAccessibleName('G정공(가상) 기업 상세에서 예상 금액 적기');
    expect(screen.queryByTestId('deal-missing-more')).not.toBeInTheDocument();
  });

  it(`Given 금액을 안 적은 회사가 ${MISSING_SHOWN}곳을 넘을 때 Then 앞 ${MISSING_SHOWN}곳만 이름을 보이고 나머지는 "외 n곳"으로 줄인다`, async () => {
    const missing = Array.from({ length: MISSING_SHOWN + 3 }, (_, index) => ({
      oppId: `opp-${index}`,
      name: `가상회사${index}`,
    }));
    given(dealNumbersWith({ pipeline: { ...DEAL_NUMBERS_SAMPLE.pipeline, missing } }));
    renderCard();
    const line = await screen.findByTestId('deal-missing');
    expect(line).toHaveTextContent(`금액을 안 적은 진행 중 회사 ${MISSING_SHOWN + 3}곳:`);
    expect(within(line).getAllByTestId('deal-missing-link')).toHaveLength(MISSING_SHOWN);
    expect(screen.getByTestId('deal-missing-more')).toHaveTextContent('외 3곳');
  });

  it('보류 회사에 적힌 금액이 있으면 합계에 넣지 않았다고 한 줄로 알리고, 없으면 그 줄이 없다', async () => {
    given();
    const first = renderCard();
    expect(await screen.findByTestId('deal-on-hold')).toHaveTextContent(
      '보류 1곳의 예상 매출 8,000만은 합계에 넣지 않았습니다',
    );
    first.unmount();
    given(dealNumbersWith({ onHold: { companyCount: 2, filledCount: 0, revenueManwon: 0 } }));
    renderCard();
    await screen.findByTestId('deal-step-table');
    expect(screen.queryByTestId('deal-on-hold')).not.toBeInTheDocument();
  });

  it('달마다 새 영업기회: 막대 여섯 개가 오래된 달부터 놓이고, 그림을 읽어 주는 말에 달마다 건수가 들어 있으며, 이번 달만 진한 색이다', async () => {
    given(
      dealNumbersWith({
        newOpportunities: {
          ...DEAL_NUMBERS_SAMPLE.newOpportunities,
          monthly: [
            { month: '2026-06', count: 1 },
            { month: '2026-07', count: 2 },
            { month: '2026-08', count: 0 },
            { month: '2026-09', count: 3 },
            { month: '2026-10', count: 2 },
            { month: '2026-11', count: 4 },
          ],
        },
      }),
    );
    renderCard();
    const chart = await screen.findByTestId('deal-monthly');
    expect(chart).toHaveAttribute('role', 'img');
    expect(chart).toHaveAttribute(
      'aria-label',
      '달마다 새 영업기회: 6월 1건, 7월 2건, 8월 0건, 9월 3건, 10월 2건, 11월 4건',
    );
    const bars = within(chart).getAllByTestId('deal-monthly-bar');
    expect(bars.map((bar) => bar.textContent)).toEqual([
      '16월',
      '27월',
      '08월',
      '39월',
      '210월',
      '411월',
    ]);
    const fills = bars.map((bar) => within(bar).getByTestId('deal-monthly-bar-fill'));
    // 가장 많은 달이 가장 높고, 0건인 달은 얇은 자국만 남는다.
    expect(fills[5].style.height).toBe(`${dealNumbersTheme.barMaxHeight}px`);
    expect(fills[1].style.height).toBe(`${dealNumbersTheme.barMaxHeight / 2}px`);
    expect(fills[2].style.height).toBe(`${dealNumbersTheme.barStub}px`);
    expect(bars[5]).toHaveAttribute('data-now', 'true');
    expect(bars.slice(0, 5).every((bar) => !bar.hasAttribute('data-now'))).toBe(true);
    expect(fills[5].style.background).not.toBe(fills[4].style.background);
  });

  it('성사한 곳 상자: 금액이 적혀 있으면 곳 수 · 예상 매출 · 예상 이익과 "추정" 풀이를 보인다', async () => {
    given();
    renderCard();
    const box = await screen.findByTestId('deal-won');
    expect(box.textContent).toBe(
      '성사한 곳 4곳 · 성사 때 적혀 있던 예상 매출 2.1억 · 예상 이익 4,100만실제로 들어온 매출이 아니라 성사 시점의 추정입니다',
    );
  });

  it('성사한 곳 상자: 금액을 적은 곳이 없으면 곳 수만 보이고 금액 말은 숨긴다', async () => {
    given(
      dealNumbersWith({
        won: { companyCount: 4, filledCount: 0, revenueManwon: 0, profitManwon: 0 },
      }),
    );
    renderCard();
    const box = await screen.findByTestId('deal-won');
    expect(box.textContent).toBe('성사한 곳 4곳');
    expect(screen.queryByTestId('deal-won-amounts')).not.toBeInTheDocument();
  });

  it('성사한 곳 상자: 원가를 적은 곳이 없어 예상 이익이 0이면 이익 말만 뺀다', async () => {
    given(
      dealNumbersWith({
        won: { companyCount: 2, filledCount: 2, revenueManwon: 9000, profitManwon: 0 },
      }),
    );
    renderCard();
    const box = await screen.findByTestId('deal-won');
    expect(box).toHaveTextContent('성사한 곳 2곳 · 성사 때 적혀 있던 예상 매출 9,000만');
    expect(box).not.toHaveTextContent('예상 이익');
  });

  it('"숫자를 내는 방법"은 접혀 있고, 다섯 줄에 서버가 준 기준(수요 확인 · 최근 12개월 · 10곳)이 들어 있다', async () => {
    given();
    renderCard();
    const method = await screen.findByTestId('deal-method');
    expect(method).not.toHaveAttribute('open');
    expect(screen.getByTestId('deal-method-toggle')).toHaveTextContent('숫자를 내는 방법');
    const lines = within(method)
      .getAllByTestId('deal-method-line')
      .map((line) => line.textContent);
    expect(lines).toEqual([
      '새 영업기회 1건 = 그 달에 "수요 확인" 단계에 처음 들어간 회사 1곳 (연락만 닿은 회사는 세지 않음)',
      '예상 매출 · 예상 원가 · 단가 = 담당자가 기업 상세에 직접 적은 값. 고칠 때마다 날짜와 함께 한 줄씩 쌓여 지난 값이 남습니다',
      '예상 이익 = 예상 매출 − 예상 원가 (원가를 안 적은 회사는 빼고 셈)',
      '성사율 = 최근 12개월에 그 단계까지 갔고 결과가 난(성사 · 거절) 회사 가운데 성사한 비율. 표본이 10곳보다 적으면 "판단 보류"',
      '기대 매출 · 기대 이익 = 예상 매출 · 예상 이익 × 지금 단계의 성사율',
    ]);
  });

  it('성사율을 세는 범위가 365일이 아니면 "최근 n일"로, 표본 기준도 서버 값으로 적는다', async () => {
    given(
      dealNumbersWith({
        basis: { ...DEAL_NUMBERS_SAMPLE.basis, closedWindowDays: 180, minSampleForRatio: 8 },
      }),
    );
    renderCard();
    const method = await screen.findByTestId('deal-method');
    expect(within(method).getAllByTestId('deal-method-line')[3]).toHaveTextContent(
      '성사율 = 최근 180일에 그 단계까지 갔고 결과가 난(성사 · 거절) 회사 가운데 성사한 비율. 표본이 8곳보다 적으면 "판단 보류"',
    );
    expect(screen.getByTestId('deal-held-notice')).toHaveTextContent('지난 기록이 8곳보다 적어');
  });

  it('Given 진행 중인 회사도 최근 새 영업기회도 없을 때 Then 숫자 칸 · 표 대신 짧은 안내 한 줄만 보인다', async () => {
    const empty = dealNumbersWith({
      newOpportunities: {
        thisMonth: 0,
        lastMonth: 0,
        inPeriod: null,
        previousPeriod: null,
        monthly: DEAL_NUMBERS_SAMPLE.newOpportunities.monthly.map((month) => ({
          ...month,
          count: 0,
        })),
      },
      pipeline: {
        companyCount: 0,
        filledCount: 0,
        revenueManwon: 0,
        profitManwon: 0,
        profitFilledCount: 0,
        expectedRevenueManwon: 0,
        expectedProfitManwon: 0,
        heldOutCount: 0,
        heldOutRevenueManwon: 0,
        bySalesStep: [],
        missing: [],
      },
      onHold: { companyCount: 0, filledCount: 0, revenueManwon: 0 },
      won: { companyCount: 0, filledCount: 0, revenueManwon: 0, profitManwon: 0 },
      estimates: [],
    });
    expect(isEmptyDealNumbers(empty)).toBe(true);
    expect(isEmptyDealNumbers(DEAL_NUMBERS_SAMPLE)).toBe(false);
    given(empty);
    renderCard();
    expect(await screen.findByTestId('deal-numbers-empty')).toHaveTextContent(
      '아직 진행 중인 회사가 없습니다 · 기업 상세의 "예상 거래"에 금액을 적으면 여기에 합쳐집니다',
    );
    expect(screen.queryByTestId('deal-tiles')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deal-step-table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deal-monthly')).not.toBeInTheDocument();
  });

  it('읽는 동안에는 조용한 한 줄만 보이고 숫자를 그리지 않는다', () => {
    mockedGet.mockReturnValue(new Promise(() => {}));
    renderCard();
    expect(screen.getByTestId('deal-numbers-loading')).toHaveTextContent(t.loading);
    expect(screen.getByTestId('deal-numbers-loading')).toHaveAttribute('role', 'status');
    expect(screen.queryByTestId('deal-tiles')).not.toBeInTheDocument();
  });

  it('Given 읽기 실패 Then 한 줄 안내와 [다시 읽기]만 보이고 숫자를 지어내지 않는다 · When [다시 읽기] Then 다시 물어 카드를 채운다', async () => {
    mockedGet.mockRejectedValueOnce(new Error('서버 오류'));
    renderCard();
    const error = await screen.findByTestId('deal-numbers-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('영업기회 · 예상 매출을 불러오지 못했습니다');
    expect(screen.queryByTestId('deal-tiles')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deal-step-table')).not.toBeInTheDocument();

    given();
    await userEvent.click(screen.getByRole('button', { name: '다시 읽기' }));
    expect(await screen.findByTestId('deal-tiles')).toBeVisible();
    expect(screen.queryByTestId('deal-numbers-error')).not.toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it('모양이 다른 응답(옛 서버)은 성공으로 치지 않고 읽기 실패로 알린다', async () => {
    mockedGet.mockResolvedValue({ data: { asOf: '2026-11-30' }, meta: {} } as never);
    renderCard();
    expect(await screen.findByTestId('deal-numbers-error')).toBeVisible();
  });

  it('When 기간이 바뀌면 Then 새 기간으로 다시 묻고, 같은 기간으로 다시 그려질 때는 묻지 않는다', async () => {
    given();
    const view = renderCard(NO_PERIOD);
    await screen.findByTestId('deal-tiles');
    expect(mockedGet).toHaveBeenCalledTimes(1);

    // 같은 기간(새 객체)으로 다시 그려져도 요청은 그대로 한 번이다.
    view.rerender(
      <MemoryRouter>
        <DealNumbersCard period={{ from: null, to: null }} reloadKey={0} />
      </MemoryRouter>,
    );
    expect(mockedGet).toHaveBeenCalledTimes(1);

    given(
      dealNumbersWith({
        newOpportunities: {
          ...DEAL_NUMBERS_SAMPLE.newOpportunities,
          inPeriod: 9,
          previousPeriod: 6,
        },
      }),
    );
    view.rerender(
      <MemoryRouter>
        <DealNumbersCard period={PERIOD} reloadKey={0} />
      </MemoryRouter>,
    );
    expect(await screen.findByText('기간 안 · 앞 기간 6건')).toBeVisible();
    expect(mockedGet).toHaveBeenCalledTimes(2);
    expect(mockedGet.mock.calls[1][1]).toEqual(PERIOD);

    // 화면의 [다시 시도](reloadKey)로도 다시 읽는다.
    view.rerender(
      <MemoryRouter>
        <DealNumbersCard period={PERIOD} reloadKey={1} />
      </MemoryRouter>,
    );
    await screen.findByTestId('deal-tiles');
    expect(mockedGet).toHaveBeenCalledTimes(3);
  });
});
