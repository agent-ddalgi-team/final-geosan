// #1025(PM 결정 2026-11-30): 기업 상세 "예상 거래" 칸 — 적힌 모습 · 적기 · 고치기 · 지난 값 · 지우기 · 보기 전용.
// 서버 호출(getDealEstimates · postDealEstimate · deleteDealEstimate)은 가짜로 바꾼 확인이며 실제 서버 연결 확인이
// 아니다(서버는 tests/ 쪽 예상 거래 금액 시험이 본다).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DealEstimateCard, { marginPercent, parseAmount } from '../DealEstimateCard';
import { ApiError } from '../../../api/client';
import {
  DEAL_ESTIMATE_CHANGED_EVENT,
  deleteDealEstimate,
  getDealEstimates,
  postDealEstimate,
} from '../../../api/dealEstimates';
import type { DealEstimate, DealEstimates } from '../../../api/dealEstimates';
import { FrameContext } from '../../frame/FrameContext';
import type { FrameValue } from '../../frame/FrameContext';

vi.mock('../../../api/dealEstimates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/dealEstimates')>()),
  getDealEstimates: vi.fn(),
  postDealEstimate: vi.fn(),
  deleteDealEstimate: vi.fn(),
}));

const CURRENT: DealEstimate = {
  estimateId: 'est-3',
  revenueManwon: 8000,
  costManwon: 6400,
  profitManwon: 1600,
  marginPercent: 20,
  unitPriceWon: 1200,
  unitPriceUnit: 'KG',
  basisNote: '월 5.5톤 · 아연도금',
  staffKey: 'park-lee',
  staffName: '영업 담당',
  createdAt: '2026-11-30T02:00:00Z',
};
const OLDER: DealEstimate = {
  ...CURRENT,
  estimateId: 'est-2',
  revenueManwon: 7000,
  costManwon: 5700,
  profitManwon: 1300,
  marginPercent: 19,
  unitPriceWon: 1150,
  basisNote: null,
  createdAt: '2026-11-20T02:00:00Z',
};
const OLDEST: DealEstimate = {
  ...CURRENT,
  estimateId: 'est-1',
  revenueManwon: 6000,
  costManwon: 4900,
  profitManwon: 1100,
  marginPercent: 18,
  unitPriceWon: null,
  unitPriceUnit: null,
  basisNote: '샘플 전 추정',
  createdAt: '2026-11-12T02:00:00Z',
};
const NO_COST: DealEstimate = {
  ...CURRENT,
  estimateId: 'est-9',
  costManwon: null,
  profitManwon: null,
  marginPercent: null,
  unitPriceWon: null,
  unitPriceUnit: null,
  basisNote: null,
  staffName: null,
};

const QUOTE_STAGE: DealEstimates['stage'] = {
  status: 'IN_PROGRESS',
  salesStep: 'MATERIAL_QUOTE',
  winRate: { won: 5, closed: 10, ratio: 0.5 },
};

function state(overrides: Partial<DealEstimates> = {}): DealEstimates {
  return {
    current: CURRENT,
    history: [],
    stage: QUOTE_STAGE,
    expected: { revenueManwon: 4000, profitManwon: 800 },
    inPipeline: true,
    ...overrides,
  };
}

const EMPTY = state({ current: null, expected: null });
const envelope = (data: DealEstimates) => ({ data, meta: {} });

function frame(overrides: Partial<FrameValue> = {}): FrameValue {
  return {
    config: null,
    staffKey: 'park-lee',
    setStaffKey: () => {},
    canRecord: true,
    setBannerMeta: () => {},
    setPageTitle: () => {},
    ...overrides,
  };
}

function renderCard(value = frame(), oppId = 'opp-1', refreshKey?: number) {
  const view = (id: string, key?: number) => (
    <FrameContext.Provider value={value}>
      <DealEstimateCard oppId={id} refreshKey={key} />
    </FrameContext.Provider>
  );
  const utils = render(view(oppId, refreshKey));
  return { rerender: (id: string, key?: number) => utils.rerender(view(id, key)) };
}

function loaded(data: DealEstimates) {
  vi.mocked(getDealEstimates).mockResolvedValue(envelope(data));
}

function apiError(status: number, message: string, fields?: { path: string; message: string }[]) {
  return new ApiError(status, { message, nextAction: '', ref: 'r-1', fields });
}

/** 창(window)에 알린 "금액이 바뀜" 신호를 모은다. */
function listenChanged() {
  const seen: unknown[] = [];
  const handler = (event: Event) => seen.push((event as CustomEvent).detail);
  window.addEventListener(DEAL_ESTIMATE_CHANGED_EVENT, handler);
  return { seen, stop: () => window.removeEventListener(DEAL_ESTIMATE_CHANGED_EVENT, handler) };
}

async function openEmptyForm(user: ReturnType<typeof userEvent.setup>) {
  loaded(EMPTY);
  renderCard();
  await user.click(await screen.findByTestId('deal-estimate-add'));
}

beforeEach(() => {
  for (const fn of [getDealEstimates, postDealEstimate, deleteDealEstimate])
    vi.mocked(fn).mockReset();
});

describe('숫자 읽기 · 이익률 계산', () => {
  it.each([
    ['8000', 8000],
    ['8,000', 8000],
    [' 1,234,567 ', 1234567],
    ['0', 0],
  ])('"%s"은 숫자 %d로 읽는다', (raw, value) => {
    expect(parseAmount(raw)).toEqual({ kind: 'number', value });
  });

  it.each(['천만', '1.5', '-5', '8,00', '1,2345', '8000만'])('"%s"은 숫자가 아니다', (raw) => {
    expect(parseAmount(raw)).toEqual({ kind: 'invalid' });
  });

  it('빈 칸은 안 적은 것으로 본다', () => {
    expect(parseAmount('   ')).toEqual({ kind: 'empty' });
  });

  it.each([
    [8000, 1600, 20],
    [7000, 1300, 19],
    [200, 1, 1], // 0.5%는 올린다
    [1000, 4, 0], // 0.4%는 내린다
    [1000, -15, -1], // -1.5%는 위쪽(-1)으로
  ])('매출 %d · 이익 %d의 이익률은 %d%% (서버와 같은 0.5 올림)', (revenue, profit, percent) => {
    expect(marginPercent(revenue, profit)).toBe(percent);
  });
});

describe('기업 상세 › 예상 거래 (#1025)', () => {
  it('Given 읽는 중 When 그리면 Then 제목과 "불러오는 중…"이 보이고 다른 화면이 찾아올 이름표(#deal-estimate)가 있다', async () => {
    vi.mocked(getDealEstimates).mockReturnValue(new Promise(() => {}));
    renderCard();
    const card = screen.getByTestId('deal-estimate');
    expect(card).toHaveAttribute('id', 'deal-estimate');
    expect(card).toHaveAttribute('data-state', 'loading');
    expect(screen.getByRole('region', { name: '예상 거래' })).toBe(card);
    expect(screen.getByTestId('deal-estimate-loading')).toHaveTextContent('불러오는 중…');
    expect(getDealEstimates).toHaveBeenCalledWith('opp-1', expect.anything());
  });

  it('Given 적어 둔 금액 When 열면 Then 매출 · 원가 · 이익(이익률)과 "단가 · 기준 · 적은 사람 · 날짜" 한 줄이 보인다', async () => {
    loaded(state());
    renderCard();
    expect(await screen.findByTestId('deal-estimate-revenue')).toHaveTextContent(
      /^예상 연 매출8,000만$/,
    );
    expect(screen.getByTestId('deal-estimate-cost')).toHaveTextContent(/^예상 원가6,400만$/);
    expect(screen.getByTestId('deal-estimate-profit')).toHaveTextContent(
      /^예상 이익1,600만이익률 20%$/,
    );
    expect(screen.getByTestId('deal-estimate-meta')).toHaveTextContent(
      /^단가 kg당 1,200원 · 기준 "월 5.5톤 · 아연도금" · 영업 담당 · 11\/30$/,
    );
    expect(screen.getByTestId('deal-estimate-hint')).toHaveTextContent(
      '담당자가 적은 추정 · 거산 쪽 숫자',
    );
    expect(screen.getByTestId('deal-estimate-footnote')).toHaveTextContent(
      '프로그램이 단가·견적을 정해 주지 않습니다. 담당자가 적은 추정이며 영업 코치·엑셀·보고서로 나가지 않습니다.',
    );
    expect(screen.getByTestId('deal-estimate')).toHaveAttribute('data-state', 'filled');
  });

  it('Given 원가를 안 적은 금액 When 열면 Then 원가는 "안 적음", 이익은 "—"와 "원가를 적으면 계산됩니다", 한 줄에는 적은 사람 키와 날짜만 보인다', async () => {
    loaded(state({ current: NO_COST, expected: { revenueManwon: 4000, profitManwon: null } }));
    renderCard();
    expect(await screen.findByTestId('deal-estimate-cost')).toHaveTextContent(/^예상 원가안 적음$/);
    expect(screen.getByTestId('deal-estimate-profit')).toHaveTextContent(
      /^예상 이익—원가를 적으면 계산됩니다$/,
    );
    expect(screen.getByTestId('deal-estimate-meta')).toHaveTextContent(/^park-lee · 11\/30$/);
    // 기대 이익은 없고 기대 매출만.
    expect(screen.getByTestId('deal-estimate-expected')).toHaveTextContent(/^→ 기대 매출 4,000만$/);
  });

  it('Given 진행 중이고 성사율이 있는 단계 When 열면 Then 단계 상자에 성사율 · 표본 · 기대 매출 · 기대 이익이 보인다', async () => {
    loaded(state());
    renderCard();
    const box = await screen.findByTestId('deal-estimate-stage');
    expect(box).toHaveAttribute('data-kind', 'rate');
    expect(box).toHaveTextContent(
      '지금 단계 자료·견적의 성사율 50% (지난 기록 10곳 가운데 5곳 성사)',
    );
    expect(screen.getByTestId('deal-estimate-expected')).toHaveTextContent(
      /^→ 기대 매출 4,000만 · 기대 이익 800만$/,
    );
  });

  it('Given 표본이 적어 성사율이 없는 단계 When 열면 Then "판단 보류"라고 알리고 기대 금액은 보이지 않는다', async () => {
    loaded(
      state({
        stage: { ...QUOTE_STAGE, winRate: { won: 2, closed: 6, ratio: null } },
        expected: null,
      }),
    );
    renderCard();
    const box = await screen.findByTestId('deal-estimate-stage');
    expect(box).toHaveAttribute('data-kind', 'held');
    expect(box).toHaveTextContent(
      /^지금 단계 자료·견적은 지난 기록이 6곳뿐이라 성사율을 내지 않습니다 \(판단 보류\)$/,
    );
    expect(screen.queryByTestId('deal-estimate-expected')).not.toBeInTheDocument();
  });

  it('Given 결과가 난 지난 기록이 하나도 없는 단계 When 열면 Then "아직 없어"라고 알린다', async () => {
    loaded(
      state({
        stage: {
          status: 'IN_PROGRESS',
          salesStep: 'DEMAND_CONFIRMED',
          winRate: { won: 0, closed: 0, ratio: null },
        },
        expected: null,
      }),
    );
    renderCard();
    expect(await screen.findByTestId('deal-estimate-stage')).toHaveTextContent(
      /^지금 단계 수요 확인은 지난 기록이 아직 없어 성사율을 내지 않습니다 \(판단 보류\)$/,
    );
  });

  it.each([
    [null, 'not-contacted', '아직 접촉 전이라 영업 분석 합계에는 들어가지 않습니다'],
    ['NOT_EXECUTED', 'not-contacted', '아직 접촉 전이라 영업 분석 합계에는 들어가지 않습니다'],
    ['WON', 'won', '성사한 회사입니다 · 영업 분석의 "성사한 곳"에 이 금액이 보입니다'],
    ['LOST', 'closed', '진행 중이 아니라 영업 분석 합계에는 들어가지 않습니다'],
    ['ON_HOLD', 'closed', '진행 중이 아니라 영업 분석 합계에는 들어가지 않습니다'],
  ])(
    'Given 영업 분석 합계에 들지 않는 회사(큰 단계 %s) When 열면 Then 단계 상자가 그 까닭을 알린다',
    async (status, kind, message) => {
      loaded(
        state({
          stage: { status, salesStep: null, winRate: null },
          expected: null,
          inPipeline: false,
        }),
      );
      renderCard();
      const box = await screen.findByTestId('deal-estimate-stage');
      expect(box).toHaveAttribute('data-kind', kind);
      expect(box).toHaveTextContent(message);
      expect(box).not.toHaveTextContent('성사율');
    },
  );

  it('Given 지난 값 둘 When [지난 값 2개]를 누르면 Then 날짜 · 매출 · 원가 · 이익(%) · 단가 · 메모 줄이 펼쳐지고 다시 누르면 접힌다', async () => {
    const user = userEvent.setup();
    loaded(state({ history: [OLDER, OLDEST] }));
    renderCard();
    const toggle = await screen.findByTestId('deal-estimate-history-toggle');
    expect(toggle).toHaveTextContent('지난 값 2개 ▾');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('deal-estimate-history')).not.toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('지난 값 2개 ▴');
    const rows = screen.getAllByTestId('deal-estimate-history-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(
      '11/20 · 매출 7,000만 · 원가 5,700만 · 이익 1,300만(19%) · kg당 1,150원',
    );
    expect(rows[1]).toHaveTextContent(
      '11/12 · 매출 6,000만 · 원가 4,900만 · 이익 1,100만(18%) · "샘플 전 추정"',
    );
    await user.click(toggle);
    expect(screen.queryByTestId('deal-estimate-history')).not.toBeInTheDocument();
  });

  it('Given 지난 값이 없음 When 열면 Then [지난 값] 단추가 없다', async () => {
    loaded(state());
    renderCard();
    await screen.findByTestId('deal-estimate-stage');
    expect(screen.queryByTestId('deal-estimate-history-toggle')).not.toBeInTheDocument();
  });

  it('Given 아직 안 적은 회사 When 열면 Then 점선 한 줄과 [예상 금액 적기]가 보인다', async () => {
    loaded(EMPTY);
    renderCard();
    expect(await screen.findByTestId('deal-estimate-empty')).toHaveTextContent(
      /^아직 적은 금액이 없습니다 · 수요 확인 단계부터 적어 두면 영업 분석에 합쳐집니다$/,
    );
    expect(screen.getByTestId('deal-estimate')).toHaveAttribute('data-state', 'empty');
    expect(screen.getByRole('button', { name: '예상 금액 적기' })).toBeEnabled();
    expect(screen.queryByTestId('deal-estimate-stage')).not.toBeInTheDocument();
  });

  it('Given 빈 칸 When [예상 금액 적기] → 값을 적고 [저장] Then 숫자로 바꾼 값을 보내고(빈 칸은 null, 메모는 앞뒤 빈칸을 뗌) 적힌 모습으로 바뀌며 창에 알린다', async () => {
    const user = userEvent.setup();
    const changed = listenChanged();
    vi.mocked(postDealEstimate).mockResolvedValueOnce(envelope(state()));
    await openEmptyForm(user);
    expect(screen.getByTestId('deal-estimate')).toHaveAttribute('data-state', 'editing');
    expect(screen.getByTestId('deal-estimate-hint')).toHaveTextContent(
      '담당자가 적는 추정 · 거산 쪽 숫자',
    );
    await user.type(screen.getByLabelText('예상 연 매출 (꼭)'), '8,000');
    await user.type(screen.getByLabelText('예상 원가 (안 적어도 됨)'), '6400');
    await user.type(screen.getByLabelText('단가 (안 적어도 됨)'), '1200');
    await user.click(within(screen.getByRole('group', { name: '단가 단위' })).getByText('kg당'));
    await user.type(
      screen.getByLabelText('기준 메모 (안 적어도 됨 · 60자)'),
      '  월 5.5톤 · 아연도금 ',
    );
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(postDealEstimate).toHaveBeenCalledTimes(1);
    expect(postDealEstimate).toHaveBeenCalledWith(
      'opp-1',
      {
        revenueManwon: 8000,
        costManwon: 6400,
        unitPriceWon: 1200,
        unitPriceUnit: 'KG',
        basisNote: '월 5.5톤 · 아연도금',
      },
      'park-lee',
    );
    expect(await screen.findByTestId('deal-estimate-profit')).toHaveTextContent(
      '1,600만이익률 20%',
    );
    expect(screen.queryByTestId('deal-estimate-form')).not.toBeInTheDocument();
    expect(changed.seen).toEqual([{ oppId: 'opp-1' }]);
    changed.stop();
  });

  it('Given 매출만 적음 When [저장] Then 원가 · 단가 · 단위 · 메모는 null로 보낸다', async () => {
    const user = userEvent.setup();
    vi.mocked(postDealEstimate).mockResolvedValueOnce(envelope(state({ current: NO_COST })));
    await openEmptyForm(user);
    await user.type(screen.getByTestId('deal-estimate-input-revenue'), '8000');
    await user.type(screen.getByTestId('deal-estimate-input-note'), '   ');
    expect(screen.queryByTestId('deal-estimate-preview')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('deal-estimate-save'));
    expect(postDealEstimate).toHaveBeenCalledWith(
      'opp-1',
      {
        revenueManwon: 8000,
        costManwon: null,
        unitPriceWon: null,
        unitPriceUnit: null,
        basisNote: null,
      },
      'park-lee',
    );
    expect(await screen.findByTestId('deal-estimate-cost')).toHaveTextContent('안 적음');
  });

  it('Given 적는 중 When 매출과 원가가 둘 다 숫자가 되면 Then "저장하면 → 예상 이익 · 이익률" 미리 보기가 보이고, 칸을 떠나면 쉼표가 붙는다', async () => {
    const user = userEvent.setup();
    await openEmptyForm(user);
    const revenue = screen.getByTestId('deal-estimate-input-revenue');
    await user.type(revenue, '8000');
    expect(screen.queryByTestId('deal-estimate-preview')).not.toBeInTheDocument();
    await user.type(screen.getByTestId('deal-estimate-input-cost'), '6400');
    expect(screen.getByTestId('deal-estimate-preview')).toHaveTextContent(
      /^저장하면 → 예상 이익 1,600만 · 이익률 20% \(매출 − 원가, 프로그램은 빼기만 합니다\)$/,
    );
    // 포커스가 원가 칸으로 옮겨 갔으므로 매출 칸은 쉼표가 붙어 있다.
    expect(revenue).toHaveValue('8,000');
    // 남은 글자 수.
    expect(screen.getByTestId('deal-estimate-note-left')).toHaveTextContent('60자 남음');
    await user.type(screen.getByTestId('deal-estimate-input-note'), '월 5.5톤');
    expect(screen.getByTestId('deal-estimate-note-left')).toHaveTextContent('54자 남음');
  });

  it('Given 적어 둔 금액 When [고치기] Then 지금 값이 칸에 들어 있고 "지난 값으로 남습니다"를 알리며, [취소]하면 보내지 않고 돌아간다', async () => {
    const user = userEvent.setup();
    loaded(state());
    renderCard();
    await user.click(await screen.findByRole('button', { name: '고치기' }));
    expect(screen.getByTestId('deal-estimate-hint')).toHaveTextContent(
      '고치는 중 · 저장하면 앞의 값은 "지난 값"으로 남습니다',
    );
    expect(screen.getByTestId('deal-estimate-input-revenue')).toHaveValue('8,000');
    expect(screen.getByTestId('deal-estimate-input-cost')).toHaveValue('6,400');
    expect(screen.getByTestId('deal-estimate-input-unitPrice')).toHaveValue('1,200');
    expect(screen.getByTestId('deal-estimate-unit-KG')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('deal-estimate-unit-LOT')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('deal-estimate-input-note')).toHaveValue('월 5.5톤 · 아연도금');
    expect(screen.getByTestId('deal-estimate-preview')).toHaveTextContent('예상 이익 1,600만');
    await user.click(screen.getByRole('button', { name: '취소' }));
    expect(postDealEstimate).not.toHaveBeenCalled();
    expect(screen.getByTestId('deal-estimate-revenue')).toHaveTextContent('8,000만');
  });

  it('Given 고치는 중 When 단위를 다른 것으로 바꿔 [저장] Then 바꾼 값을 보내고 서버가 준 새 모습(지난 값 1개)을 보인다', async () => {
    const user = userEvent.setup();
    loaded(state());
    const next: DealEstimate = {
      ...CURRENT,
      estimateId: 'est-4',
      revenueManwon: 9000,
      profitManwon: 2600,
      marginPercent: 29,
      unitPriceUnit: 'PIECE',
    };
    vi.mocked(postDealEstimate).mockResolvedValueOnce(
      envelope(state({ current: next, history: [CURRENT] })),
    );
    renderCard();
    await user.click(await screen.findByTestId('deal-estimate-edit'));
    const revenue = screen.getByTestId('deal-estimate-input-revenue');
    await user.clear(revenue);
    await user.type(revenue, '9000');
    await user.click(screen.getByTestId('deal-estimate-unit-PIECE'));
    await user.click(screen.getByTestId('deal-estimate-save'));
    expect(postDealEstimate).toHaveBeenCalledWith(
      'opp-1',
      {
        revenueManwon: 9000,
        costManwon: 6400,
        unitPriceWon: 1200,
        unitPriceUnit: 'PIECE',
        basisNote: '월 5.5톤 · 아연도금',
      },
      'park-lee',
    );
    expect(await screen.findByTestId('deal-estimate-revenue')).toHaveTextContent('9,000만');
    expect(screen.getByTestId('deal-estimate-meta')).toHaveTextContent('단가 개당 1,200원');
    expect(screen.getByTestId('deal-estimate-history-toggle')).toHaveTextContent('지난 값 1개');
  });

  it.each([
    ['매출을 비움', { revenue: '' }, 'revenueManwon', '예상 연 매출을 적어 주세요.'],
    ['매출 0', { revenue: '0' }, 'revenueManwon', '1 ~ 9,999,999만 원 사이로 적어 주세요.'],
    [
      '매출이 한도보다 큼',
      { revenue: '10,000,000' },
      'revenueManwon',
      '1 ~ 9,999,999만 원 사이로 적어 주세요.',
    ],
    [
      '매출에 글자',
      { revenue: '8천만' },
      'revenueManwon',
      '소수점 없이 숫자만 적어 주세요. 쉼표는 괜찮습니다.',
    ],
    [
      '매출에 소수점',
      { revenue: '1.5' },
      'revenueManwon',
      '소수점 없이 숫자만 적어 주세요. 쉼표는 괜찮습니다.',
    ],
    [
      '원가가 한도보다 큼',
      { revenue: '8000', cost: '99999999' },
      'costManwon',
      '0 ~ 9,999,999만 원 사이로 적어 주세요.',
    ],
    [
      '단가 0',
      { revenue: '8000', unitPrice: '0', unit: 'KG' },
      'unitPriceWon',
      '1 ~ 999,999,999원 사이로 적어 주세요.',
    ],
    [
      '단가만 있고 단위 없음',
      { revenue: '8000', unitPrice: '1200' },
      'unitPriceUnit',
      '단가의 단위를 골라 주세요.',
    ],
    [
      '단위만 있고 단가 없음',
      { revenue: '8000', unit: 'KG' },
      'unitPriceWon',
      '단위만 골랐습니다. 단가를 적거나 단위를 한 번 더 눌러 풀어 주세요.',
    ],
    [
      '메모 61자',
      { revenue: '8000', note: '가'.repeat(61) },
      'basisNote',
      '60자 이내로 적어 주세요.',
    ],
  ] as const)(
    'Given %s When [저장] Then 그 칸 아래에 글이 보이고 서버로 보내지 않는다',
    async (_name, values, field, message) => {
      const user = userEvent.setup();
      await openEmptyForm(user);
      const fill = async (testId: string, text: string | undefined) => {
        if (!text) return;
        await user.click(screen.getByTestId(testId));
        await user.paste(text);
      };
      const input: { revenue?: string; cost?: string; unitPrice?: string; note?: string } = values;
      await fill('deal-estimate-input-revenue', input.revenue);
      await fill('deal-estimate-input-cost', input.cost);
      await fill('deal-estimate-input-unitPrice', input.unitPrice);
      await fill('deal-estimate-input-note', input.note);
      if ('unit' in values)
        await user.click(screen.getByTestId(`deal-estimate-unit-${values.unit}`));
      await user.click(screen.getByTestId('deal-estimate-save'));
      expect(screen.getByTestId(`deal-estimate-error-${field}`)).toHaveTextContent(message);
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(postDealEstimate).not.toHaveBeenCalled();
      expect(screen.getByTestId('deal-estimate')).toHaveAttribute('data-state', 'editing');
    },
  );

  it('Given 칸 아래 오류 글 When 그 칸을 고치면 Then 글이 사라지고, 메모가 60자를 넘으면 "n자 넘음"으로 알린다', async () => {
    const user = userEvent.setup();
    await openEmptyForm(user);
    await user.click(screen.getByTestId('deal-estimate-save'));
    const revenue = screen.getByLabelText('예상 연 매출 (꼭)');
    expect(revenue).toHaveAttribute('aria-invalid', 'true');
    expect(revenue).toHaveAccessibleDescription(/예상 연 매출을 적어 주세요\./);
    await user.type(revenue, '8000');
    expect(screen.queryByTestId('deal-estimate-error-revenueManwon')).not.toBeInTheDocument();
    expect(revenue).not.toHaveAttribute('aria-invalid');
    await user.click(screen.getByTestId('deal-estimate-input-note'));
    await user.paste('가'.repeat(62));
    expect(screen.getByTestId('deal-estimate-note-left')).toHaveTextContent('2자 넘음');
  });

  it('Given 고른 단위 When 한 번 더 누르면 Then 풀린다', async () => {
    const user = userEvent.setup();
    await openEmptyForm(user);
    const chip = screen.getByTestId('deal-estimate-unit-SQM');
    expect(chip).toHaveTextContent('㎡당');
    await user.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    await user.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'false');
  });

  it('Given 서버가 칸 오류(400)를 줌 When [저장] Then 그 칸 아래에 서버 글을 보이고 적던 값은 그대로다', async () => {
    const user = userEvent.setup();
    const changed = listenChanged();
    vi.mocked(postDealEstimate).mockRejectedValueOnce(
      apiError(400, '예상 거래 금액을 확인해 주세요.', [
        { path: 'basisNote', message: '연락처는 저장하지 않습니다.' },
        { path: 'costManwon', message: '0 ~ 9,999,999만 원 사이로 적어 주세요.' },
      ]),
    );
    await openEmptyForm(user);
    await user.type(screen.getByTestId('deal-estimate-input-revenue'), '8000');
    await user.type(screen.getByTestId('deal-estimate-input-note'), '담당 010-0000-0000');
    await user.click(screen.getByTestId('deal-estimate-save'));
    expect(await screen.findByTestId('deal-estimate-error-basisNote')).toHaveTextContent(
      '연락처는 저장하지 않습니다.',
    );
    expect(screen.getByTestId('deal-estimate-error-costManwon')).toHaveTextContent(
      '0 ~ 9,999,999만 원 사이로 적어 주세요.',
    );
    expect(screen.queryByTestId('deal-estimate-form-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('deal-estimate-input-revenue')).toHaveValue('8,000');
    expect(screen.getByTestId('deal-estimate-save')).toBeEnabled();
    expect(changed.seen).toEqual([]);
    changed.stop();
  });

  it('Given 서버가 모르는 칸의 오류를 줌 When [저장] Then 한 줄로 보인다', async () => {
    const user = userEvent.setup();
    vi.mocked(postDealEstimate).mockRejectedValueOnce(
      apiError(400, '예상 거래 금액을 확인해 주세요.', [
        { path: 'somethingElse', message: '모르는 칸입니다.' },
      ]),
    );
    await openEmptyForm(user);
    await user.type(screen.getByTestId('deal-estimate-input-revenue'), '8000');
    await user.click(screen.getByTestId('deal-estimate-save'));
    expect(await screen.findByTestId('deal-estimate-form-error')).toHaveTextContent(
      '저장하지 못했습니다 (예상 거래 금액을 확인해 주세요. 모르는 칸입니다.)',
    );
  });

  it('Given 서버가 403(보기 전용)을 줌 When [저장] Then 한 줄로 알리고 입력 칸은 열린 채다', async () => {
    const user = userEvent.setup();
    vi.mocked(postDealEstimate).mockRejectedValueOnce(
      apiError(403, '보기 전용 계정은 기록할 수 없습니다.'),
    );
    await openEmptyForm(user);
    await user.type(screen.getByTestId('deal-estimate-input-revenue'), '8000');
    await user.click(screen.getByTestId('deal-estimate-save'));
    expect(await screen.findByTestId('deal-estimate-form-error')).toHaveTextContent(
      '저장하지 못했습니다 (보기 전용 계정은 기록할 수 없습니다.)',
    );
    expect(screen.getByTestId('deal-estimate-form')).toBeInTheDocument();
  });

  it('Given 서버에 닿지 못함 When [저장] Then "서버에 연결하지 못했습니다"를 한 줄로 보인다', async () => {
    const user = userEvent.setup();
    vi.mocked(postDealEstimate).mockRejectedValueOnce(new Error('boom'));
    await openEmptyForm(user);
    await user.type(screen.getByTestId('deal-estimate-input-revenue'), '8000');
    await user.click(screen.getByTestId('deal-estimate-save'));
    expect(await screen.findByTestId('deal-estimate-form-error')).toHaveTextContent(
      '저장하지 못했습니다 (서버에 연결하지 못했습니다.)',
    );
  });

  it('Given 지금 값 When [지우기] Then 먼저 "이 줄을 지울까요?"를 묻고, [취소]하면 지우지 않고, [지우기]하면 지운 뒤 서버가 준 모습을 보이며 창에 알린다', async () => {
    const user = userEvent.setup();
    const changed = listenChanged();
    loaded(state({ history: [OLDER] }));
    vi.mocked(deleteDealEstimate).mockResolvedValueOnce(
      envelope(state({ current: OLDER, history: [] })),
    );
    renderCard();
    await user.click(await screen.findByRole('button', { name: '지금 값 지우기' }));
    const confirm = screen.getByTestId('deal-estimate-remove-confirm');
    expect(confirm).toHaveTextContent('이 줄을 지울까요?');
    expect(confirm).toHaveTextContent('지우면 바로 앞의 값이 지금 값이 됩니다');
    await user.click(within(confirm).getByRole('button', { name: '취소' }));
    expect(screen.queryByTestId('deal-estimate-remove-confirm')).not.toBeInTheDocument();
    expect(deleteDealEstimate).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('deal-estimate-remove-current'));
    await user.click(screen.getByTestId('deal-estimate-remove-yes'));
    expect(deleteDealEstimate).toHaveBeenCalledWith('opp-1', 'est-3', 'park-lee');
    expect(await screen.findByText('7,000만')).toBeInTheDocument();
    expect(screen.queryByTestId('deal-estimate-remove-confirm')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deal-estimate-history-toggle')).not.toBeInTheDocument();
    expect(changed.seen).toEqual([{ oppId: 'opp-1' }]);
    changed.stop();
  });

  it('Given 하나뿐인 지금 값 When 지우면 Then 아직 안 적은 한 줄로 돌아간다', async () => {
    const user = userEvent.setup();
    loaded(state());
    vi.mocked(deleteDealEstimate).mockResolvedValueOnce(envelope(EMPTY));
    renderCard();
    await user.click(await screen.findByTestId('deal-estimate-remove-current'));
    expect(screen.getByTestId('deal-estimate-remove-confirm')).not.toHaveTextContent(
      '바로 앞의 값',
    );
    await user.click(screen.getByTestId('deal-estimate-remove-yes'));
    expect(await screen.findByTestId('deal-estimate-empty')).toBeInTheDocument();
  });

  it('Given 펼친 지난 값 When 한 줄의 [지우기] → [지우기] Then 그 줄 번호로 지우고 남은 줄만 보이며 창에 알린다', async () => {
    const user = userEvent.setup();
    const changed = listenChanged();
    loaded(state({ history: [OLDER, OLDEST] }));
    vi.mocked(deleteDealEstimate).mockResolvedValueOnce(envelope(state({ history: [OLDER] })));
    renderCard();
    await user.click(await screen.findByTestId('deal-estimate-history-toggle'));
    await user.click(screen.getByRole('button', { name: '11/12 값 지우기' }));
    const row = screen.getAllByTestId('deal-estimate-history-row')[1];
    expect(within(row).getByTestId('deal-estimate-remove-confirm')).toHaveTextContent(
      '이 줄을 지울까요?',
    );
    await user.click(within(row).getByTestId('deal-estimate-remove-yes'));
    expect(deleteDealEstimate).toHaveBeenCalledWith('opp-1', 'est-1', 'park-lee');
    await waitFor(() => expect(screen.getAllByTestId('deal-estimate-history-row')).toHaveLength(1));
    expect(screen.getByTestId('deal-estimate-history-toggle')).toHaveTextContent('지난 값 1개');
    expect(changed.seen).toEqual([{ oppId: 'opp-1' }]);
    changed.stop();
  });

  it('Given 지우기가 실패 When [지우기] Then 한 줄로 알리고 값은 그대로이며 창에 알리지 않는다', async () => {
    const user = userEvent.setup();
    const changed = listenChanged();
    loaded(state());
    vi.mocked(deleteDealEstimate).mockRejectedValueOnce(apiError(404, '지울 금액 줄이 없습니다.'));
    renderCard();
    await user.click(await screen.findByTestId('deal-estimate-remove-current'));
    await user.click(screen.getByTestId('deal-estimate-remove-yes'));
    expect(await screen.findByTestId('deal-estimate-remove-error')).toHaveTextContent(
      '지우지 못했습니다 (지울 금액 줄이 없습니다.)',
    );
    expect(screen.getByTestId('deal-estimate-revenue')).toHaveTextContent('8,000만');
    expect(changed.seen).toEqual([]);
    changed.stop();
  });

  it('Given 보기 전용 계정 When 적어 둔 금액을 열면 Then 숫자와 지난 값은 보이고 [고치기] · [지우기]는 없다', async () => {
    const user = userEvent.setup();
    loaded(state({ history: [OLDER] }));
    renderCard(frame({ canRecord: false, staffKey: 'viewer' }));
    expect(await screen.findByTestId('deal-estimate-revenue')).toHaveTextContent('8,000만');
    await user.click(screen.getByTestId('deal-estimate-history-toggle'));
    expect(screen.getAllByTestId('deal-estimate-history-row')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '고치기' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /지우기/ })).not.toBeInTheDocument();
  });

  it.each([
    ['보기 전용 계정', { canRecord: false, staffKey: 'viewer' }],
    ['담당자를 고르지 않음', { canRecord: false, staffKey: null }],
  ])(
    'Given %s When 아직 안 적은 회사를 열면 Then 글만 보이고 [예상 금액 적기]는 없다',
    async (_name, who) => {
      loaded(EMPTY);
      renderCard(frame(who));
      expect(await screen.findByTestId('deal-estimate-empty')).toHaveTextContent(
        '아직 적은 금액이 없습니다',
      );
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    },
  );

  it('Given 읽기가 실패 When 열면 Then 한 줄로 알리고(값을 지어내지 않음), [다시 읽기]를 누르면 다시 읽어 보인다', async () => {
    const user = userEvent.setup();
    vi.mocked(getDealEstimates)
      .mockRejectedValueOnce(apiError(500, '서버 오류'))
      .mockResolvedValueOnce(envelope(state()));
    renderCard();
    expect(await screen.findByTestId('deal-estimate-load-error')).toHaveTextContent(
      '예상 거래 금액을 불러오지 못했습니다',
    );
    expect(screen.getByTestId('deal-estimate')).toHaveAttribute('data-state', 'error');
    expect(screen.queryByTestId('deal-estimate-revenue')).not.toBeInTheDocument();
    expect(screen.queryByTestId('deal-estimate-add')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다시 읽기' }));
    expect(await screen.findByTestId('deal-estimate-revenue')).toHaveTextContent('8,000만');
    expect(getDealEstimates).toHaveBeenCalledTimes(2);
  });

  it('Given 한 회사를 보는 중 When 다른 회사로 바뀌면 Then 그 회사 것을 다시 읽고 열려 있던 입력 칸은 닫힌다', async () => {
    const user = userEvent.setup();
    vi.mocked(getDealEstimates).mockImplementation((oppId) =>
      Promise.resolve(envelope(oppId === 'opp-1' ? state() : EMPTY)),
    );
    const { rerender } = renderCard();
    await user.click(await screen.findByTestId('deal-estimate-edit'));
    expect(screen.getByTestId('deal-estimate-form')).toBeInTheDocument();
    rerender('opp-2');
    expect(await screen.findByTestId('deal-estimate-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('deal-estimate-form')).not.toBeInTheDocument();
    expect(getDealEstimates).toHaveBeenCalledTimes(2);
    expect(getDealEstimates).toHaveBeenLastCalledWith('opp-2', expect.anything());
  });

  it('Given 같은 회사 When 페이지가 넘긴 다시 읽기 값이 바뀌면 Then 조용히 다시 읽어 단계 상자가 새 값으로 바뀐다', async () => {
    vi.mocked(getDealEstimates)
      .mockResolvedValueOnce(envelope(state()))
      .mockResolvedValueOnce(
        envelope(
          state({
            stage: {
              status: 'IN_PROGRESS',
              salesStep: 'VISIT_SAMPLE',
              winRate: { won: 8, closed: 10, ratio: 0.8 },
            },
            expected: { revenueManwon: 6400, profitManwon: 1280 },
          }),
        ),
      );
    const { rerender } = renderCard(frame(), 'opp-1', 1);
    expect(await screen.findByTestId('deal-estimate-stage')).toHaveTextContent('자료·견적');
    rerender('opp-1', 2);
    await waitFor(() =>
      expect(screen.getByTestId('deal-estimate-stage')).toHaveTextContent(
        '지금 단계 방문·샘플의 성사율 80%',
      ),
    );
    expect(screen.getByTestId('deal-estimate-expected')).toHaveTextContent(
      '기대 매출 6,400만 · 기대 이익 1,280만',
    );
    // 다시 읽는 동안 "불러오는 중"으로 깜빡이지 않는다.
    expect(screen.queryByTestId('deal-estimate-loading')).not.toBeInTheDocument();
    expect(getDealEstimates).toHaveBeenCalledTimes(2);
  });
  describe('주소 끝 "#deal-estimate"로 왔을 때', () => {
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;

    beforeEach(() => {
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
      Element.prototype.scrollIntoView = original;
      window.history.replaceState(null, '', '/');
    });

    it('Given 영업 홈의 [적기 →]로 온 주소 When 값을 다 읽으면 Then 이 칸을 화면 가운데로 한 번 옮긴다', async () => {
      window.history.replaceState(null, '', '/#deal-estimate');
      loaded(EMPTY);
      renderCard();
      await screen.findByTestId('deal-estimate-empty');
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
      expect(scrollIntoView.mock.instances[0]).toBe(screen.getByTestId('deal-estimate'));
    });

    it('Given 주소 끝 이름이 없음 When 값을 다 읽으면 Then 화면을 옮기지 않는다', async () => {
      loaded(EMPTY);
      renderCard();
      await screen.findByTestId('deal-estimate-empty');
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});
