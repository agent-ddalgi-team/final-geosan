// #921 영업 홈 "누가 봐도 · 진행 중인 회사" 표. 서버 응답은 손으로 만든 가상 값이다(실제 서버 계산은
// tests/unit/u7/test_dashboard_progress.py). 회사 이름은 모두 가상이다.
// #983: 다음 일정 칸의 [일정 잡기]·[바꾸기]와 카드 머리 아래 작은 단계 칸 자리. 저장 요청은 가짜로 바꾼 확인이며
// 실제 서버 연결 확인이 아니다(저장 본문 · 실패 안내는 schedule/__tests__/ScheduleQuickEdit.test.tsx).
// #1011(PM 결정 2026-11-29): 표는 5줄 높이 + 표 안에서 넘겨 보기. 이 시험 환경(jsdom)은 화면을 그리지 않아 줄 높이가
// 늘 0이므로, 높이를 재는 시험은 줄 높이(offsetHeight)를 흉내 낸 값으로 확인한다(실제 브라우저에서 본 것이 아니다).
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ProgressTable, { STAGE_COLORS, lastContactText, tableRows } from '../ProgressTable';
import type { Dashboard, ProgressCompany } from '../../../api/dashboardTypes';
import { getSalesQuestions } from '../../../api/client';
import { FrameContext } from '../../frame/FrameContext';
import { resetScheduleQuestions } from '../../schedule/scheduleKinds';
import { dashboardTexts } from '../../../labels/ko';
import {
  choiceChip,
  colors,
  homePalette,
  homeProgressTable,
  tagPalette,
} from '../../../theme/tokens';

// 바로 일정 잡기 칸이 종류 목록을 만들려고 질문 파일을 읽는다. 여기서는 응답이 오지 않게 막아 둔다(대면·전화·메일만 보임).
vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  getSalesQuestions: vi.fn(() => new Promise(() => {})),
}));

beforeEach(() => {
  resetScheduleQuestions();
  vi.mocked(getSalesQuestions).mockClear();
});

const TODAY = '2026-11-25';

function company(overrides: Partial<ProgressCompany> & { oppId: string }): ProgressCompany {
  return {
    customerName: `가상 ${overrides.oppId}`,
    lastContactAt: null,
    nextScheduleAt: null,
    nextScheduleNote: null,
    stalled: false,
    ...overrides,
  };
}

const companies: Dashboard['progressCompanies'] = {
  NOT_CONTACTED: [company({ oppId: 'n1', customerName: '가상미접촉' })],
  IN_CONTACT: [
    company({
      oppId: 'c1',
      customerName: '가상접촉',
      lastContactAt: '2026-11-18',
      lastContactMethod: 'CALL',
      lastContactStaffKey: 'park-lee',
      lastContactStaffName: '영업 담당',
      nextScheduleAt: '2026-11-28',
      nextScheduleNote: '전화',
    }),
    company({
      oppId: 'c2',
      customerName: '가상멈춤',
      lastContactAt: '2026-11-05',
      lastContactMethod: 'VISIT',
      lastContactStaffKey: 'kim-gwajang',
      lastContactStaffName: '검수 담당',
      stalled: true,
    }),
  ],
  QUOTE_SAMPLE: [
    company({
      oppId: 'q1',
      customerName: '가상견적',
      lastContactAt: '2026-11-14',
      lastContactMethod: 'EMAIL',
      lastContactStaffKey: 'park-lee',
      lastContactStaffName: '영업 담당',
      nextScheduleAt: '2026-11-21',
      nextScheduleNote: '견적 회신',
    }),
  ],
  WON: [company({ oppId: 'w1', customerName: '가상성사', lastContactAt: '2026-11-24' })],
  ON_HOLD: [company({ oppId: 'h1', customerName: '가상보류' })],
};

function renderTable(props: Partial<React.ComponentProps<typeof ProgressTable>> = {}): {
  onClearStage: ReturnType<typeof vi.fn>;
  unmount: () => void;
} {
  const onClearStage = vi.fn();
  // 표가 받는 담당자 값과 공통 틀 값은 영업 홈에서 늘 같이 간다(기록할 수 없으면 둘 다 없음).
  const staffKey = props.staffKey === undefined ? 'park-lee' : props.staffKey;
  const view = render(
    <MemoryRouter>
      <FrameContext.Provider
        value={{
          config: null,
          staffKey,
          setStaffKey: () => {},
          canRecord: staffKey !== null,
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <ProgressTable
          companies={companies}
          today={TODAY}
          stage={null}
          onClearStage={onClearStage}
          staffKey="park-lee"
          {...props}
        />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
  return { onClearStage, unmount: view.unmount };
}

function rowTexts(): string[][] {
  return screen.getAllByTestId('dashboard-progress-row').map((row) =>
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent ?? ''),
  );
}

it('기본은 접촉 · 견적·샘플 · 성사 회사를 멈춘 회사 → 다음 일정 가까운 순으로 한 줄씩 보인다', () => {
  renderTable();
  expect(screen.getByTestId('dashboard-progress-table-count')).toHaveTextContent('4곳');
  expect(rowTexts()).toEqual([
    // #972: 멈춘 회사는 회사 이름 옆에 "멈춘 회사" 꼬리표가 붙는다(예전에는 노란 줄).
    // #983: 다음 일정 칸은 일정이 없으면 "일정 없음" + [일정 잡기], 있으면 지금 글 + [바꾸기]
    // (예전에는 일정 없는 멈춘 회사가 "⚠ 다음 일정 없음", 그 밖은 "—"였다).
    ['가상멈춤멈춘 회사', '접촉', '검수 담당', '11/5 대면 · 20일 전', '일정 없음일정 등록'],
    ['가상견적', '견적·샘플', '영업 담당', '11/14 메일 · 11일 전', '지난 일정 11/21수정'],
    ['가상접촉', '접촉', '영업 담당', '11/18 전화 · 7일 전', '11/28 전화수정'],
    ['가상성사', '성사', '—', '11/24 · 어제', '일정 없음일정 등록'],
  ]);
  // 일정 글만 따로: 멈춘 회사의 "일정 없음"과 지난 일정은 주의색 굵게, 멈추지 않은 회사의 "일정 없음"은 보조 글자색.
  const next = screen.getAllByTestId('dashboard-progress-next-text');
  expect(next.map((cell) => cell.textContent)).toEqual([
    '일정 없음',
    '지난 일정 11/21',
    '11/28 전화',
    '일정 없음',
  ]);
  expect(next[0].firstElementChild).toHaveStyle({
    color: homePalette.orangeText,
    fontWeight: '600',
  });
  expect(next[1].firstElementChild).toHaveStyle({
    color: homePalette.orangeText,
    fontWeight: '600',
  });
  expect(next[3].firstElementChild).toHaveStyle({ color: colors.textSecondary });
  const stalled = screen.getAllByTestId('dashboard-progress-row')[0];
  expect(stalled).toHaveAttribute('data-stalled', 'true');
  expect(within(stalled).getByRole('link', { name: '가상멈춤' })).toHaveAttribute(
    'href',
    '/opportunities/c2',
  );
  expect(screen.queryByText('가상미접촉')).not.toBeInTheDocument();
  expect(screen.queryByText('가상보류')).not.toBeInTheDocument();
});

it('[내 회사만]은 마지막 접촉을 내가 적은 회사, [멈춘 회사만]은 멈춘 회사만 보인다', async () => {
  renderTable();
  await userEvent.click(screen.getByTestId('dashboard-progress-filter-mine'));
  expect(rowTexts().map((row) => row[0])).toEqual(['가상견적', '가상접촉']);
  await userEvent.click(screen.getByTestId('dashboard-progress-filter-stalled'));
  expect(rowTexts().map((row) => row[0])).toEqual(['가상멈춤멈춘 회사']);
  await userEvent.click(screen.getByTestId('dashboard-progress-filter-all'));
  expect(rowTexts()).toHaveLength(4);
});

it('담당자를 고르지 않았으면 [내 회사만]이 없다', () => {
  renderTable({ staffKey: null });
  expect(screen.queryByTestId('dashboard-progress-filter-mine')).not.toBeInTheDocument();
});

it('단계를 고르면 그 단계(보류 포함)만 보이고 [모든 단계 보기]로 푼다', async () => {
  const { onClearStage } = renderTable({ stage: 'ON_HOLD' });
  expect(rowTexts().map((row) => row[0])).toEqual(['가상보류']);
  expect(rowTexts()[0][3]).toBe(dashboardTexts.tableNoContact);
  await userEvent.click(screen.getByRole('button', { name: dashboardTexts.tableStageClear }));
  expect(onClearStage).toHaveBeenCalledTimes(1);
});

it('조건에 맞는 회사가 없으면 빈 안내 한 줄', async () => {
  renderTable({ companies: { IN_CONTACT: [] } });
  expect(screen.getByTestId('dashboard-progress-table-empty')).toHaveTextContent(
    dashboardTexts.tableEmpty,
  );
});

describe('#1011 표는 5줄 높이로 보이고 나머지 줄은 표 안에서 넘겨 본다', () => {
  const SHOWN = homeProgressTable.rowsShown;
  // 흉내 낸 높이(px): 제목 줄 30, 보통 줄 40, "멈춘 회사" 꼬리표가 붙은 줄 46, 일정 잡기 칸이 펴진 줄 240.
  const HEAD = 30;
  const LINE = 40;
  const STALLED_LINE = 46;
  const OPEN_LINE = 240;
  const realOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  const realOffsetTop = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');
  const realClientHeight = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight');

  function lineHeight(element: HTMLElement): number {
    if (element.tagName === 'THEAD') return HEAD;
    if (element.tagName !== 'TR' || element.parentElement?.tagName !== 'TBODY') return 0;
    if (element.querySelector('[data-testid="schedule-quick-edit"]')) return OPEN_LINE;
    return element.getAttribute('data-stalled') === 'true' ? STALLED_LINE : LINE;
  }

  /** 화면이 그려진 것처럼 줄 높이 · 줄 위치 · 상자 안쪽 높이를 흉내 낸다(끝나면 afterEach가 되돌린다). */
  function fakeLayout() {
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return lineHeight(this);
      },
    });
    // 줄의 위치 = 제목 줄 + 앞 줄들의 높이(표 맨 위에서부터).
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      configurable: true,
      get(this: HTMLElement) {
        if (this.tagName !== 'TR' || this.parentElement?.tagName !== 'TBODY') return 0;
        let top = HEAD;
        for (let line = this.previousElementSibling; line; line = line.previousElementSibling) {
          top += lineHeight(line as HTMLElement);
        }
        return top;
      },
    });
    // 상자 안쪽 높이 = 묶은 높이(가로 넘김 막대는 없다고 본다).
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return Number.parseFloat(this.style?.maxHeight ?? '') || 0;
      },
    });
  }

  afterEach(() => {
    if (realOffsetHeight) {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', realOffsetHeight);
    }
    if (realOffsetTop) Object.defineProperty(HTMLElement.prototype, 'offsetTop', realOffsetTop);
    if (realClientHeight)
      Object.defineProperty(Element.prototype, 'clientHeight', realClientHeight);
    vi.unstubAllGlobals();
  });

  /** 가상 회사 count곳(접촉 칸). 이름 순으로 줄이 선다. 첫 곳만 내 담당(마지막 접촉을 내가 적음). */
  function many(count: number, over: Record<number, Partial<ProgressCompany>> = {}) {
    return {
      IN_CONTACT: Array.from({ length: count }, (_, index) =>
        company({
          oppId: `m${index}`,
          customerName: `가상${String(index).padStart(2, '0')}`,
          ...over[index],
        }),
      ),
    };
  }
  const box = () => screen.getByTestId('dashboard-progress-scroll');
  const rowNamed = (name: string) =>
    screen.getByRole('link', { name }).closest('tr') as HTMLElement;

  it(`Given 줄 높이를 잴 수 있는 화면에 8곳 When 표를 그림 Then 줄 8개가 모두 있고 상자 높이는 제목 줄 + 앞 ${SHOWN}줄, 아래에 "나머지 3곳" 안내가 보인다`, () => {
    fakeLayout();
    renderTable({ companies: many(8) });
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(8);
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    expect(box().style.overflowY).toBe('auto');
    // 가로로 좁을 때 옆으로 넘기는 것은 그대로다.
    expect(box().style.overflowX).toBe('auto');
    expect(within(box()).getByRole('table').style.minWidth).toBe('560px');
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent(
      /^아래로 스크롤하면 나머지 3개사를 확인할 수 있습니다\.$/,
    );
    // 표 아래 안내는 표 상자 다음에 온다.
    expect(
      box().compareDocumentPosition(screen.getByTestId('dashboard-progress-scroll-hint')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('Given 11곳(전에는 앞 8곳만 그렸다) When 표를 그림 Then 11줄이 모두 있고 [모두 보기] · [접기] 단추는 없으며 "나머지 6곳" 안내가 보인다', () => {
    // 바뀐 동작(PM 결정 2026-11-29 #1011): 전에는 "8곳을 넘으면 앞 8곳만 보이고 [모두 보기]로 편 뒤 [접기]로 접는다"였다.
    fakeLayout();
    renderTable({ companies: many(11) });
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(11);
    expect(screen.getByTestId('dashboard-progress-table-count')).toHaveTextContent('11곳');
    expect(screen.queryByTestId('dashboard-progress-show-all')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /모두 보기/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '접기' })).not.toBeInTheDocument();
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent(
      /^아래로 스크롤하면 나머지 6개사를 확인할 수 있습니다\.$/,
    );
  });

  it('Given 줄마다 높이가 다름(멈춘 회사 꼬리표) When 표를 그림 Then 고정 값이 아니라 앞 5줄을 실제로 잰 높이를 쓴다', () => {
    fakeLayout();
    // 멈춘 회사 2곳이 맨 위로 온다(높이 46). 나머지 앞 3줄은 40.
    renderTable({ companies: many(7, { 5: { stalled: true }, 6: { stalled: true } }) });
    expect(rowTexts().map((row) => row[0])[0]).toBe('가상05멈춘 회사');
    expect(box().style.maxHeight).toBe(`${HEAD + 2 * STALLED_LINE + 3 * LINE}px`);
  });

  it('Given 좁은 화면이라 상자 아래에 가로 넘김 막대(두께 15)가 있음 When 표를 그림 Then 막대 두께만큼 높이를 더해 5번째 줄이 가려지지 않는다', () => {
    fakeLayout();
    // 상자의 바깥 높이 = 안쪽 높이 + 가로 넘김 막대 15.
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.getAttribute('data-testid') === 'dashboard-progress-scroll'
          ? this.clientHeight + 15
          : lineHeight(this);
      },
    });
    renderTable({ companies: many(8) });
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE + 15}px`);
  });

  it(`Given ${SHOWN}곳 이하 When 표를 그림 Then 높이를 묶지 않고 안내 글 · 초점 · 이름도 없다(전과 같은 모습)`, () => {
    fakeLayout();
    renderTable({ companies: many(SHOWN) });
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(SHOWN);
    expect(box().style.maxHeight).toBe('');
    expect(box().style.overflowY).toBe('');
    expect(box()).not.toHaveAttribute('tabindex');
    expect(box()).not.toHaveAttribute('role');
    expect(box()).not.toHaveAttribute('aria-label');
    expect(screen.queryByTestId('dashboard-progress-scroll-hint')).not.toBeInTheDocument();
  });

  it(`Given ${SHOWN}곳을 넘음 When 표를 그림 Then 표 상자는 키보드로 넘길 수 있고(초점) 이름이 있으며, 제목 줄은 위에 붙어 카드 바탕색으로 덮인다`, () => {
    fakeLayout();
    renderTable({ companies: many(6) });
    expect(box()).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('region', { name: dashboardTexts.tableScrollLabel })).toBe(box());
    expect(dashboardTexts.tableScrollLabel).toBe('진행 중인 회사 목록, 아래로 넘겨 더 보기');
    const heads = within(box()).getAllByRole('columnheader');
    expect(heads).toHaveLength(5);
    for (const head of heads) {
      expect(head).toHaveStyle({ position: 'sticky', top: '0px', background: colors.bgContainer });
    }
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent('나머지 1개사');
  });

  it('Given 7곳 가운데 내 담당 1곳 When [내 담당]으로 걸러 봄 Then 높이 묶음과 안내가 풀리고, [전체]로 돌아오면 다시 묶인다', async () => {
    fakeLayout();
    renderTable({ companies: many(7, { 0: { lastContactStaffKey: 'park-lee' } }) });
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    await userEvent.click(screen.getByTestId('dashboard-progress-filter-mine'));
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(1);
    expect(box().style.maxHeight).toBe('');
    expect(box()).not.toHaveAttribute('tabindex');
    expect(screen.queryByTestId('dashboard-progress-scroll-hint')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('dashboard-progress-filter-all'));
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent('나머지 2개사');
  });

  it('Given 걸러 본 뒤에도 5곳을 넘음 When [오래 연락 없는 회사]만 봄 Then 그 줄들로 다시 재고 안내의 곳 수도 그 목록 기준이다', async () => {
    fakeLayout();
    const stalled = Object.fromEntries(
      Array.from({ length: 6 }, (_, index) => [index, { stalled: true }]),
    );
    renderTable({ companies: many(9, stalled) });
    // 전체: 멈춘 회사 6곳이 위로 → 앞 5줄 모두 46.
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * STALLED_LINE}px`);
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent('나머지 4개사');
    await userEvent.click(screen.getByTestId('dashboard-progress-filter-stalled'));
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(6);
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent('나머지 1개사');
  });

  it('Given 5번째 줄 When 일정 잡기 칸을 폄 Then 다시 재서 상자가 그만큼 커지고(칸이 잘리지 않는다) 닫으면 줄어든다', async () => {
    fakeLayout();
    renderTable({ companies: many(8) });
    const closed = HEAD + SHOWN * LINE;
    expect(box().style.maxHeight).toBe(`${closed}px`);
    const fifth = rowNamed('가상04');
    await userEvent.click(within(fifth).getByTestId('dashboard-progress-schedule-button'));
    expect(within(fifth).getByTestId('schedule-quick-edit')).toBeInTheDocument();
    expect(box().style.maxHeight).toBe(`${closed - LINE + OPEN_LINE}px`);
    // 상자가 커져 다섯 줄이 다 들어오므로 넘긴 위치는 맨 위 그대로다.
    expect(box().scrollTop).toBe(0);
    await userEvent.click(within(fifth).getByTestId('schedule-quick-cancel'));
    expect(box().style.maxHeight).toBe(`${closed}px`);
  });

  it('Given 7번째 줄(상자 아래쪽) When 일정 잡기 칸을 폄 Then 펴진 줄이 다 들어오게 상자가 커지고 그 줄이 보이게 상자 안에서만 넘기며, 닫으면 5줄 높이로 돌아온다', async () => {
    fakeLayout();
    renderTable({ companies: many(8) });
    const height = HEAD + SHOWN * LINE;
    const seventh = rowNamed('가상06');
    await userEvent.click(within(seventh).getByTestId('dashboard-progress-schedule-button'));
    expect(seventh).toHaveAttribute('data-editing', 'true');
    // 펴진 줄(240)이 5줄 높이(200)보다 길다. 상자를 제목 줄 + 그 줄만큼 키워 칸 아랫부분이 잘리지 않게 한다.
    expect(box().style.maxHeight).toBe(`${HEAD + OPEN_LINE}px`);
    expect(box().style.maxHeight).not.toBe(`${height}px`);
    // 펴진 줄: 위 = 30 + 6 × 40 = 270. 윗부분을 제목 줄 바로 아래에 맞춘다.
    expect(box().scrollTop).toBe(6 * LINE);
    await userEvent.click(within(seventh).getByTestId('schedule-quick-cancel'));
    expect(box().style.maxHeight).toBe(`${height}px`);
  });

  it('Given 화면을 그리지 않는 환경(잰 높이 0) When 8곳 Then 높이를 묶지 않고 줄을 모두 보인다(안내 · 초점도 붙이지 않는다)', () => {
    renderTable({ companies: many(8) });
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(8);
    expect(box().style.maxHeight).toBe('');
    expect(box()).not.toHaveAttribute('tabindex');
    expect(screen.queryByTestId('dashboard-progress-scroll-hint')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-show-all')).not.toBeInTheDocument();
  });

  it('Given 크기 변화를 알려 주는 브라우저 When 창이 좁아져 줄이 높아짐 Then 표를 지켜보다 다시 재고, 화면을 떠나면 지켜보기를 그만둔다', () => {
    fakeLayout();
    const watched: Element[] = [];
    const callbacks: Array<() => void> = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe(target: Element) {
          watched.push(target);
        }
        unobserve() {}
        disconnect() {
          disconnect();
        }
      },
    );
    const { unmount } = renderTable({ companies: many(8) });
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    expect(watched.at(-1)).toBe(within(box()).getByRole('table'));
    // 창이 좁아져 글이 두 줄이 된 것처럼: 모든 줄이 60으로 높아진다.
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.tagName === 'THEAD' ? HEAD : this.tagName === 'TR' ? 60 : 0;
      },
    });
    act(() => callbacks.at(-1)?.());
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * 60}px`);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
  it(`#1025 Given 예상 연 매출 열이 보이는 8곳 When 표를 그림 Then 줄 8개가 모두 있고 상자 높이는 그대로 제목 줄 + 앞 ${SHOWN}줄이며, 새 열 머리도 위에 붙어 있다`, () => {
    fakeLayout();
    renderTable({ companies: many(8), estimates: { m0: 8000, m6: 12600 } });
    expect(screen.getAllByTestId('dashboard-progress-row')).toHaveLength(8);
    expect(screen.getAllByTestId('dashboard-progress-estimate')).toHaveLength(8);
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    expect(box().style.overflowY).toBe('auto');
    expect(box().style.overflowX).toBe('auto');
    expect(screen.getByTestId('dashboard-progress-scroll-hint')).toHaveTextContent(
      /^아래로 스크롤하면 나머지 3개사를 확인할 수 있습니다\.$/,
    );
    // 열이 하나 늘어난 만큼 표 최소 폭을 넓힌다(다음 일정 칸 자리를 그대로 두려고). 더 좁으면 표 안에서 옆으로 넘겨 본다.
    expect(within(box()).getByRole('table').style.minWidth).toBe(
      `${homeProgressTable.minWidth + homeProgressTable.estimateColumnWidth}px`,
    );
    const head = screen.getByTestId('dashboard-progress-estimate-head');
    expect(head.style.position).toBe('sticky');
    expect(head.style.top).toBe('0px');
  });

  it('#1025 Given 예상 연 매출 열이 보이는 7곳 When 5번째 줄에서 일정 잡기 칸을 폄 Then 전처럼 상자가 그만큼 커지고 닫으면 줄어든다', async () => {
    fakeLayout();
    renderTable({ companies: many(7), estimates: {} });
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
    await userEvent.click(
      within(rowNamed('가상04')).getByTestId('dashboard-progress-schedule-button'),
    );
    expect(within(rowNamed('가상04')).getByTestId('schedule-quick-edit')).toBeVisible();
    expect(box().style.maxHeight).toBe(`${HEAD + (SHOWN - 1) * LINE + OPEN_LINE}px`);
    await userEvent.click(
      within(rowNamed('가상04')).getByTestId('dashboard-progress-schedule-button'),
    );
    expect(box().style.maxHeight).toBe(`${HEAD + SHOWN * LINE}px`);
  });
});

it('옛 서버(칸 없음)면 표를 그리지 않는다', () => {
  render(
    <MemoryRouter>
      <ProgressTable
        companies={undefined}
        today={TODAY}
        stage={null}
        onClearStage={() => {}}
        staffKey={null}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByTestId('dashboard-progress-table')).not.toBeInTheDocument();
});

it('lastContactText·tableRows: 옛 서버라 방식이 없으면 날짜와 며칠 전만, 이름이 같으면 번호 순', () => {
  expect(lastContactText(company({ oppId: 'x', lastContactAt: '2026-11-25' }), TODAY)).toBe(
    '11/25 · 오늘',
  );
  const rows = tableRows(
    {
      IN_CONTACT: [
        company({ oppId: 'b', customerName: '같은이름' }),
        company({ oppId: 'a', customerName: '같은이름' }),
      ],
    },
    ['IN_CONTACT'],
  );
  expect(rows.map((row) => row.oppId)).toEqual(['a', 'b']);
});

it('#972: 멈춘 회사는 노란 줄 대신 회사 이름 옆 "멈춘 회사" 주의 꼬리표로 보이고, 멈추지 않은 회사에는 붙지 않는다', () => {
  renderTable();
  const rows = screen.getAllByTestId('dashboard-progress-row');
  const tag = within(rows[0]).getByTestId('dashboard-progress-stalled-tag');
  expect(tag).toHaveTextContent(dashboardTexts.tableStalledTag);
  expect(tag).toHaveStyle({ background: tagPalette.warn.bg, color: tagPalette.warn.fg });
  expect(rows[0].style.background).toBe('');
  expect(screen.getAllByTestId('dashboard-progress-stalled-tag')).toHaveLength(1);
});

it('#972: 단계 꼬리표는 접촉 · 견적·샘플이 보라, 성사가 초록이고 알약 모양이 아니다', () => {
  renderTable();
  const tags = screen.getAllByTestId('dashboard-progress-stage-tag');
  expect(tags.map((tag) => tag.textContent)).toEqual(['접촉', '견적·샘플', '접촉', '성사']);
  expect(tags[0]).toHaveStyle({ background: tagPalette.accent.bg, color: tagPalette.accent.fg });
  expect(tags[1]).toHaveStyle({ background: tagPalette.accent.bg, color: tagPalette.accent.fg });
  expect(tags[3]).toHaveStyle({ background: tagPalette.ok.bg, color: tagPalette.ok.fg });
  expect(tags[0]).toHaveStyle({ borderRadius: '6px' });
  expect(STAGE_COLORS.NOT_CONTACTED).toEqual(tagPalette.neutral);
  expect(STAGE_COLORS.ON_HOLD).toEqual(tagPalette.neutral);
});

it('#972: 고른 거르기 단추는 강조 연한 바탕 + 강조 테두리 + 굵은 강조 글자, 나머지는 흰 바탕', async () => {
  renderTable();
  const all = screen.getByTestId('dashboard-progress-filter-all');
  const stalled = screen.getByTestId('dashboard-progress-filter-stalled');
  expect(all).toHaveAttribute('aria-pressed', 'true');
  expect(all).toHaveStyle({
    background: choiceChip.selected.bg,
    color: choiceChip.selected.fg,
    fontWeight: '600',
  });
  expect(stalled).toHaveStyle({ background: choiceChip.idle.bg, color: choiceChip.idle.fg });
  await userEvent.click(stalled);
  expect(stalled).toHaveAttribute('aria-pressed', 'true');
  expect(stalled).toHaveStyle({ background: choiceChip.selected.bg });
  expect(all).toHaveAttribute('aria-pressed', 'false');
});

describe('#983 → #992 제목 옆 작은 단계 칸 자리', () => {
  it('넘겨받은 단계 칸은 제목 줄 안, 제목 바로 뒤 · 거르기 단추 앞에 놓이고 표는 그 아래다', () => {
    // #983에서는 제목 줄(제목 + 거르기 단추) 아래 한 줄이었다. PM 결정(2026-11-29, #992)으로 제목 바로 옆으로 옮겼다.
    renderTable({ stages: <div data-testid="stage-slot">단계 칸</div> });
    const card = screen.getByTestId('dashboard-progress-table');
    const slot = within(card).getByTestId('stage-slot');
    const title = within(card).getByRole('heading', { level: 2 });
    const order = [
      title,
      slot,
      screen.getByTestId('dashboard-progress-filter-all'),
      within(card).getByRole('table'),
    ];
    for (let index = 1; index < order.length; index += 1) {
      expect(
        order[index - 1].compareDocumentPosition(order[index]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    const head = screen.getByTestId('dashboard-progress-head');
    expect(head).toContainElement(title);
    expect(head).toContainElement(slot);
    expect(head).toContainElement(screen.getByTestId('dashboard-progress-filter-all'));
    expect(title.nextElementSibling).toBe(slot);
    expect(head).not.toContainElement(within(card).getByRole('table'));
  });

  it('#992 설명 줄: 단계 칸이 있으면 "영업 단계 칸을 누르면 …"이 제목 줄 아래 · 표 위에 보이고, 꼬리표 풀이는 넘겨받았을 때만 끝에 붙는다', () => {
    const view = render(
      <MemoryRouter>
        <ProgressTable
          companies={companies}
          today={TODAY}
          stage={null}
          onClearStage={() => {}}
          staffKey="park-lee"
          stages={<div data-testid="stage-slot">단계 칸</div>}
          stagesLegend={dashboardTexts.stageHintEntered}
        />
      </MemoryRouter>,
    );
    const hint = screen.getByTestId('dashboard-stage-hint');
    expect(hint).toHaveTextContent(
      /^영업 단계를 선택하면 아래 목록에 해당 단계의 기업만 표시됩니다\. · ‘\+2’는 이번 주 해당 단계에 진입한 기업이 2개사라는 뜻입니다\.$/,
    );
    const head = screen.getByTestId('dashboard-progress-head');
    expect(head.nextElementSibling).toBe(hint);
    expect(
      hint.compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    view.unmount();
    renderTable({ stages: <div data-testid="stage-slot">단계 칸</div> });
    expect(screen.getByTestId('dashboard-stage-hint')).toHaveTextContent(
      /^영업 단계를 선택하면 아래 목록에 해당 단계의 기업만 표시됩니다\.$/,
    );
  });

  it('#992 설명 줄: 단계를 골랐으면 지금 "○○" n곳을 보는 중(n = 목록의 그 단계 회사 수)이 가운데에 끼고, 단계 칸도 고른 단계도 없으면 줄 자체가 없다', () => {
    const view = render(
      <MemoryRouter>
        <ProgressTable
          companies={companies}
          today={TODAY}
          stage="IN_CONTACT"
          onClearStage={() => {}}
          staffKey="park-lee"
          stages={<div data-testid="stage-slot">단계 칸</div>}
          stagesLegend={dashboardTexts.stageHintEntered}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('dashboard-stage-hint')).toHaveTextContent(
      /^영업 단계를 선택하면 아래 목록에 해당 단계의 기업만 표시됩니다\. · 지금 "접촉" 2곳을 보는 중 모든 단계 보기 · ‘\+2’는 이번 주 해당 단계에 진입한 기업이 2개사라는 뜻입니다\.$/,
    );
    expect(screen.getByTestId('dashboard-progress-stage')).toHaveTextContent(
      /^지금 "접촉" 2곳을 보는 중 모든 단계 보기$/,
    );
    view.unmount();
    // 단계 칸 없이 단계만 고른 표: 누르는 법 · 꼬리표 풀이 없이 "보는 중"만.
    const only = render(
      <MemoryRouter>
        <ProgressTable
          companies={companies}
          today={TODAY}
          stage="ON_HOLD"
          onClearStage={() => {}}
          staffKey="park-lee"
          stagesLegend={dashboardTexts.stageHintEntered}
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('dashboard-stage-hint')).toHaveTextContent(
      /^지금 "보류" 1곳을 보는 중 모든 단계 보기$/,
    );
    only.unmount();
    renderTable();
    expect(screen.queryByTestId('dashboard-stage-hint')).not.toBeInTheDocument();
  });

  it('옛 서버라 회사 목록이 없어도 단계 칸이 있으면 카드와 단계 칸은 보이고, 표 · 곳 수 · 거르기는 지어내지 않는다', () => {
    renderTable({ companies: undefined, stages: <div data-testid="stage-slot">단계 칸</div> });
    const card = screen.getByTestId('dashboard-progress-table');
    expect(within(card).getByRole('heading', { level: 2 })).toHaveTextContent(
      new RegExp(`^${dashboardTexts.tableTitle}$`),
    );
    expect(within(card).getByTestId('stage-slot')).toBeInTheDocument();
    expect(within(card).queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-table-count')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-filter-all')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-table-empty')).not.toBeInTheDocument();
  });
});

describe('#983 다음 일정 칸에서 바로 일정 잡기 · 바꾸기', () => {
  const buttonOf = (name: string) =>
    within(screen.getByRole('link', { name }).closest('tr') as HTMLElement).getByTestId(
      'dashboard-progress-schedule-button',
    );

  it('일정이 없는 줄은 [일정 잡기], 있는 줄(지난 일정 포함)은 [바꾸기]이고, 단추 이름에 회사 이름이 실린다', () => {
    renderTable();
    expect(buttonOf('가상멈춤')).toHaveTextContent(/^일정 등록$/);
    expect(buttonOf('가상멈춤')).toHaveAccessibleName('가상멈춤 일정 등록');
    expect(buttonOf('가상견적')).toHaveTextContent(/^수정$/);
    expect(buttonOf('가상견적')).toHaveAccessibleName('가상견적 일정 수정');
    expect(buttonOf('가상접촉')).toHaveTextContent(/^수정$/);
    expect(buttonOf('가상성사')).toHaveTextContent(/^일정 등록$/);
    // 처음에는 어느 줄도 펴져 있지 않다.
    expect(screen.queryByTestId('schedule-quick-edit')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-pick-staff')).not.toBeInTheDocument();
  });

  it('단추를 누르면 그 줄의 다음 일정 칸 안(같은 칸 아래)에 일정 잡기 칸이 펴지고, 지금 일정이 안내 줄에 보인다', async () => {
    renderTable();
    await userEvent.click(buttonOf('가상견적'));
    const row = screen.getByRole('link', { name: '가상견적' }).closest('tr') as HTMLElement;
    const cell = within(row).getByTestId('dashboard-progress-next');
    const editor = within(cell).getByTestId('schedule-quick-edit');
    expect(buttonOf('가상견적')).toHaveAttribute('aria-expanded', 'true');
    // 지난 일정(11/21, 오늘은 11/25)은 "(지남)"이 붙고, 지난 날짜는 날짜 칸에 미리 넣지 않는다.
    expect(within(editor).getByTestId('schedule-quick-current')).toHaveTextContent(
      '현재 일정 11/21 견적 회신 (기한 경과) · 저장하면 변경된 일정이 달력에 표시됩니다.',
    );
    expect(within(editor).getByTestId('schedule-quick-date')).toHaveValue('');
    expect(within(editor).getByTestId('schedule-quick-date')).toHaveAttribute('min', TODAY);
    expect(within(editor).getByTestId('schedule-quick-note')).toHaveValue('견적 회신');
    // 다른 줄의 칸은 그대로다.
    expect(screen.getAllByTestId('schedule-quick-edit')).toHaveLength(1);
  });

  it('한 번에 한 줄만 펴진다: 다른 줄 단추를 누르면 앞 줄은 닫히고, 같은 단추나 [취소]로 닫는다', async () => {
    renderTable();
    await userEvent.click(buttonOf('가상견적'));
    await userEvent.click(buttonOf('가상접촉'));
    expect(screen.getAllByTestId('schedule-quick-edit')).toHaveLength(1);
    const open = screen.getByTestId('schedule-quick-edit');
    expect(screen.getByRole('link', { name: '가상접촉' }).closest('tr')).toContainElement(open);
    expect(buttonOf('가상견적')).toHaveAttribute('aria-expanded', 'false');
    // 앞으로 잡힌 일정(11/28 전화)은 그 날짜 · 내용으로 시작한다.
    expect(within(open).getByTestId('schedule-quick-date')).toHaveValue('2026-11-28');
    expect(within(open).getByTestId('schedule-quick-note')).toHaveValue('전화');
    expect(within(open).getByTestId('schedule-quick-current')).toHaveTextContent(
      '현재 일정 11/28 전화 · 저장하면',
    );
    await userEvent.click(within(open).getByTestId('schedule-quick-cancel'));
    expect(screen.queryByTestId('schedule-quick-edit')).not.toBeInTheDocument();
    await userEvent.click(buttonOf('가상멈춤'));
    expect(screen.getByTestId('schedule-quick-current')).toHaveTextContent(
      '현재 일정이 없습니다. 저장하면 달력에 표시됩니다.',
    );
    await userEvent.click(buttonOf('가상멈춤'));
    expect(screen.queryByTestId('schedule-quick-edit')).not.toBeInTheDocument();
  });

  it('보기 전용 · 담당자 미선택이면 단추가 눌리지 않고 표 위에 "먼저 담당자를 고르세요"가 보인다', async () => {
    renderTable({ staffKey: null });
    expect(screen.getByTestId('dashboard-progress-pick-staff')).toHaveTextContent(
      /^먼저 담당자를 선택해 주세요\.$/,
    );
    const buttons = screen.getAllByTestId('dashboard-progress-schedule-button');
    expect(buttons).toHaveLength(4);
    for (const button of buttons) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('title', '먼저 담당자를 선택해 주세요.');
      expect(button).toHaveAccessibleDescription('먼저 담당자를 선택해 주세요.');
    }
    await userEvent.click(buttons[0]);
    expect(screen.queryByTestId('schedule-quick-edit')).not.toBeInTheDocument();
  });

  it('보일 회사가 없으면 잠긴 단추도 없으므로 "먼저 담당자를 고르세요"도 보이지 않는다', () => {
    renderTable({ staffKey: null, companies: { IN_CONTACT: [] } });
    expect(screen.getByTestId('dashboard-progress-table-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-pick-staff')).not.toBeInTheDocument();
  });
});

describe('#1025 맨 오른쪽 "예상 연 매출" 열', () => {
  const heads = () => screen.getAllByRole('columnheader').map((head) => head.textContent);

  it('Given 금액을 넘겨받지 않음(읽는 중 · 못 읽음) Then 열을 그리지 않고 표는 전과 같은 다섯 칸 · 같은 최소 폭이다', () => {
    const first = renderTable();
    expect(heads()).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정']);
    expect(screen.queryByTestId('dashboard-progress-estimate-head')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-progress-estimate')).not.toBeInTheDocument();
    expect(screen.queryByText('적기 →')).not.toBeInTheDocument();
    expect(screen.getByRole('table').style.minWidth).toBe(`${homeProgressTable.minWidth}px`);
    first.unmount();
    // null도 같다(영업 홈은 못 읽으면 null을 넘긴다).
    renderTable({ estimates: null });
    expect(heads()).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정']);
    expect(rowTexts().every((row) => row.length === 5)).toBe(true);
  });

  it('Given 회사별 금액 Then 다음 일정 오른쪽에 "예상 연 매출" 열이 생기고, 적은 회사는 금액이 억·만 단위로 오른쪽 맞춤으로 보인다', () => {
    renderTable({ estimates: { c1: 8000, q1: 65000 } });
    expect(heads()).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정', '예상 연 매출']);
    expect(screen.getByTestId('dashboard-progress-estimate-head').style.textAlign).toBe('right');
    const cellOf = (name: string) =>
      within(screen.getByRole('link', { name }).closest('tr') as HTMLElement).getByTestId(
        'dashboard-progress-estimate',
      );
    expect(cellOf('가상접촉').textContent).toBe('8,000만');
    expect(cellOf('가상견적').textContent).toBe('6.5억');
    expect(cellOf('가상접촉').style.textAlign).toBe('right');
    expect(cellOf('가상접촉').style.whiteSpace).toBe('nowrap');
    expect(cellOf('가상접촉').style.fontVariantNumeric).toBe('tabular-nums');
    // 금액이 있는 줄에는 [적기 →]가 없다.
    expect(within(cellOf('가상접촉')).queryByRole('link')).not.toBeInTheDocument();
    // 다른 칸(회사 · 단계 · 담당 · 마지막 접촉 · 다음 일정)은 그대로다.
    expect(rowTexts().map((row) => row.slice(0, 2))).toEqual([
      ['가상멈춤멈춘 회사', '접촉'],
      ['가상견적', '견적·샘플'],
      ['가상접촉', '접촉'],
      ['가상성사', '성사'],
    ]);
  });

  it('Given 금액을 안 적은 회사 Then 흐린 "없음"과 그 회사 기업 상세의 "예상 거래" 칸으로 가는 [적기 →]가 보인다', () => {
    renderTable({ estimates: { c1: 8000 } });
    const row = screen.getByRole('link', { name: '가상멈춤' }).closest('tr') as HTMLElement;
    const cell = within(row).getByTestId('dashboard-progress-estimate');
    expect(cell.textContent).toBe('없음 적기 →');
    const link = within(cell).getByTestId('dashboard-progress-estimate-write');
    expect(link).toHaveAttribute('href', '/opportunities/c2#deal-estimate');
    expect(link).toHaveAccessibleName('가상멈춤 예상 연 매출 적기');
    // 0만 원도 적은 값이다("없음"으로 바꾸지 않는다).
    expect(screen.getAllByTestId('dashboard-progress-estimate-write')).toHaveLength(3);
  });

  it('Given 예상 매출 0만 원으로 적은 회사 Then "없음"이 아니라 "0만"으로 보인다', () => {
    renderTable({ estimates: { c1: 0 } });
    const row = screen.getByRole('link', { name: '가상접촉' }).closest('tr') as HTMLElement;
    expect(within(row).getByTestId('dashboard-progress-estimate').textContent).toBe('0만');
  });

  it('Given 열이 보이는 표 When [일정 잡기]를 누르면 Then 일정 잡기 칸은 전처럼 다음 일정 칸 안에 펴지고 금액 칸은 그대로다', async () => {
    renderTable({ estimates: { c2: 5000 } });
    const row = screen.getByRole('link', { name: '가상멈춤' }).closest('tr') as HTMLElement;
    await userEvent.click(within(row).getByTestId('dashboard-progress-schedule-button'));
    expect(
      within(within(row).getByTestId('dashboard-progress-next')).getByTestId('schedule-quick-edit'),
    ).toBeVisible();
    expect(within(row).getByTestId('dashboard-progress-estimate').textContent).toBe('5,000만');
  });

  it('Given 단계 칸으로 미접촉만 보는 중 Then 그 줄에도 같은 열이 보인다', () => {
    renderTable({ stage: 'NOT_CONTACTED', estimates: {} });
    expect(rowTexts()).toHaveLength(1);
    expect(screen.getByTestId('dashboard-progress-estimate')).toHaveTextContent('없음 적기 →');
  });

  describe('표 상자가 좁을 때(오른쪽 영업 코치 칸이 열린 노트북): 열 대신 단계 아래 둘째 줄', () => {
    // 이 시험 환경(jsdom)은 화면을 그리지 않아 폭이 늘 0이다. 표 상자의 안쪽 폭(clientWidth)을 흉내 낸 값으로 확인한다
    // (실제 브라우저에서 본 것이 아니다).
    const realClientWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');
    let boxWidth = 0;
    function fakeBoxWidth(width: number) {
      boxWidth = width;
      Object.defineProperty(Element.prototype, 'clientWidth', {
        configurable: true,
        get(this: Element) {
          return this.getAttribute('data-testid') === 'dashboard-progress-scroll' ? boxWidth : 0;
        },
      });
    }
    afterEach(() => {
      if (realClientWidth) Object.defineProperty(Element.prototype, 'clientWidth', realClientWidth);
      vi.unstubAllGlobals();
    });
    const NARROW = homeProgressTable.estimateColumnFrom - 150;
    const lineOf = (name: string) =>
      within(screen.getByRole('link', { name }).closest('tr') as HTMLElement).getByTestId(
        'dashboard-progress-estimate-line',
      );

    it('Given 표 상자가 기준 폭보다 좁음 Then 열 · 열 머리를 그리지 않고(표 폭은 전과 같다) 단계 꼬리표 아래에 "예상 8,000만"이 작은 둘째 줄로 보인다', () => {
      fakeBoxWidth(NARROW);
      renderTable({ estimates: { c1: 8000, q1: 65000 } });
      expect(heads()).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정']);
      expect(screen.queryByTestId('dashboard-progress-estimate')).not.toBeInTheDocument();
      expect(screen.getByRole('table').style.minWidth).toBe(`${homeProgressTable.minWidth}px`);
      expect(lineOf('가상접촉').textContent).toBe('예상 8,000만');
      expect(lineOf('가상견적').textContent).toBe('예상 6.5억');
      // 둘째 줄은 단계 칸 안, 단계 꼬리표 바로 아래다.
      const row = screen.getByRole('link', { name: '가상접촉' }).closest('tr') as HTMLElement;
      const stageCell = within(row).getByTestId('dashboard-progress-stage-tag').parentElement;
      expect(stageCell).toContainElement(lineOf('가상접촉'));
      expect(within(row).getByTestId('dashboard-progress-stage-tag').nextElementSibling).toBe(
        lineOf('가상접촉'),
      );
      // 무엇의 금액인지 손을 올리면 뜬다.
      expect(lineOf('가상접촉')).toHaveAttribute('title', '예상 연 매출');
    });

    it('Given 좁은 표에서 금액을 안 적은 회사 Then 둘째 줄이 그 회사 기업 상세의 "예상 거래" 칸으로 가는 [금액 적기 →]다', () => {
      fakeBoxWidth(NARROW);
      renderTable({ estimates: { c1: 8000 } });
      const line = lineOf('가상멈춤');
      expect(line.textContent).toBe('금액 적기 →');
      const link = within(line).getByTestId('dashboard-progress-estimate-write');
      expect(link).toHaveAttribute('href', '/opportunities/c2#deal-estimate');
      expect(link).toHaveAccessibleName('가상멈춤 예상 연 매출 적기');
    });

    it('Given 표 상자가 기준 폭 이상 Then 열로 보이고 둘째 줄은 없다 · 금액을 넘겨받지 않으면 좁아도 둘째 줄이 없다', () => {
      fakeBoxWidth(homeProgressTable.estimateColumnFrom);
      const wide = renderTable({ estimates: { c1: 8000 } });
      expect(heads()).toContain('예상 연 매출');
      expect(screen.queryByTestId('dashboard-progress-estimate-line')).not.toBeInTheDocument();
      wide.unmount();
      fakeBoxWidth(NARROW);
      renderTable();
      expect(heads()).toEqual(['회사', '단계', '담당', '마지막 접촉', '다음 일정']);
      expect(screen.queryByTestId('dashboard-progress-estimate-line')).not.toBeInTheDocument();
    });

    it('Given 크기 변화를 알려 주는 브라우저 When 영업 코치 칸이 열려 표 상자가 좁아짐 Then 열이 둘째 줄로 바뀌고, 다시 넓어지면 열로 돌아오며, 화면을 떠나면 지켜보기를 그만둔다', () => {
      const observers: Array<{ target?: Element; callback: () => void }> = [];
      const disconnect = vi.fn();
      vi.stubGlobal(
        'ResizeObserver',
        class {
          private entry: { target?: Element; callback: () => void };
          constructor(callback: () => void) {
            this.entry = { callback };
            observers.push(this.entry);
          }
          observe(target: Element) {
            this.entry.target = target;
          }
          unobserve() {}
          disconnect() {
            disconnect();
          }
        },
      );
      fakeBoxWidth(1100);
      const { unmount } = renderTable({ estimates: { c1: 8000 } });
      expect(heads()).toContain('예상 연 매출');
      const scrollBox = screen.getByTestId('dashboard-progress-scroll');
      const watcher = () => observers.filter((entry) => entry.target === scrollBox).at(-1);
      expect(watcher()).toBeDefined();

      boxWidth = NARROW;
      act(() => watcher()?.callback());
      expect(heads()).not.toContain('예상 연 매출');
      expect(lineOf('가상접촉').textContent).toBe('예상 8,000만');

      boxWidth = 1100;
      act(() => watcher()?.callback());
      expect(heads()).toContain('예상 연 매출');
      expect(screen.queryByTestId('dashboard-progress-estimate-line')).not.toBeInTheDocument();

      unmount();
      expect(disconnect).toHaveBeenCalled();
    });
  });
});
