// 기업 상세 › 한눈에(#997 시안 "나"): 갈래 "통화로 알아낸 것"과 한눈에 위 주황 알림 "아직 정하지 않은 것".
// 담당자가 "올리기"로 확인한 것만 갈래에 들어간다(결정 전 · 올리지 않은 것은 없다). 요청 함수는 가짜로 바꾼 확인이며
// 실제 서버 연결 확인이 아니다. 회사 · 사람 · 글은 지어낸 것이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../../api/client';
import { postLearnedFacts } from '../../../api/learnedFacts';
import type {
  DetailHeader,
  EvidenceView,
  LearnedFactView,
  ScoreItemView,
} from '../../../api/types';
import detailFixture from '../../../test/fixtures/opportunity-detail-apjeong.json';
import { learnedFact, memoFact } from '../../../test/learnedFacts';
import { staffFact } from '../../../theme/tokens';
import { FrameContext } from '../../frame/FrameContext';
import DetailGlance from '../DetailGlance';
import PendingFactsAlert from '../PendingFactsAlert';
import { GLANCE_LINES_SHOWN, glanceGroupsOf, learnedGlanceLines } from '../glanceKeys';

vi.mock('../../../api/learnedFacts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/learnedFacts')>()),
  postLearnedFacts: vi.fn(),
}));

const mockedLearned = vi.mocked(postLearnedFacts);
const meta = { updatedAt: '2026-11-29T03:00:00Z' };

const header: DetailHeader = {
  ...(detailFixture.data.header as unknown as DetailHeader),
  classificationCode: 'CONDITIONAL_WAIT',
  coreEvidenceRecheck: false,
  highlights: [],
  researchSource: 'CASE_FILE',
  summaryLine: '육각볼트·스터드를 단조로 만드는 회사',
};
const scoreItems: ScoreItemView[] = [
  {
    itemCode: 'NEW_MATERIAL',
    label: '소재',
    state: 'CONFIRMED',
    weight: 10,
    score: 10,
    summary: '철계 탄소강이라 아연도금 소재와 맞습니다.',
    evidenceIds: ['ev-1'],
  },
  // 확보하지 못한 근거 줄 하나: "확인할 점" 갈래가 생긴다.
  {
    itemCode: 'NEW_RECORD',
    label: '납품실적',
    state: 'ESTIMATED',
    weight: 10,
    score: 0,
    summary: '납품 산업이 거산 소개서와 다릅니다.',
    evidenceIds: ['ev-1'],
  },
];
const evidence: EvidenceView[] = [
  {
    evidenceId: 'ev-1',
    sourceGrade: 'B',
    certainty: 'CONFIRMED',
    isLlmProposed: false,
    quote: '탄소강',
    sourceRef: '홈페이지',
    subject: 'MATERIAL',
  },
];

const SHOWN = learnedFact({ decision: 'SHOWN' });
const SWITCH = learnedFact({
  questionId: 'SWITCH_INTENT',
  question: '외주처를 바꿀 생각이 있나요?',
  keyword: '외주처 바꿀 생각',
  answerId: 'YES',
  answer: '있음',
  heardAnswerId: 'YES',
  heardAnswer: '있음',
  decision: 'SHOWN',
});
const QUOTE_PENDING = learnedFact({
  questionId: 'QUOTE_REQUEST',
  question: '자료나 견적을 요청했나요?',
  keyword: '자료·견적 요청',
  answerId: 'QUOTE',
  answer: '견적 요청',
  heardAnswerId: 'QUOTE',
  heardAnswer: '견적 요청',
  day: '2026-11-25',
  method: 'EMAIL',
  recordId: 'outcome-1125',
});

function frame(
  node: React.ReactNode,
  staff: { staffKey: string | null; canRecord: boolean } = {
    staffKey: 'park-lee',
    canRecord: true,
  },
) {
  return (
    <FrameContext.Provider
      value={{
        config: null,
        ...staff,
        setStaffKey: () => {},
        setBannerMeta: () => {},
        setPageTitle: () => {},
      }}
    >
      {node}
    </FrameContext.Provider>
  );
}

function renderGlance(props: Partial<React.ComponentProps<typeof DetailGlance>> = {}) {
  const onGoRecord = vi.fn();
  render(
    frame(
      <DetailGlance
        header={header}
        processLinks={[]}
        evidence={evidence}
        scoreItems={scoreItems}
        onGoRecord={onGoRecord}
        {...props}
      />,
    ),
  );
  return onGoRecord;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('나. 한눈에 › 갈래 "통화로 알아낸 것" (#997)', () => {
  it('Given 올린 답 · 결정 전 · 올리지 않은 답 When 갈래를 만들면 Then 올린 것만 들어가고 "맞는 점" 다음 자리에 온다', () => {
    const groups = glanceGroupsOf({
      header,
      processLinks: [],
      evidence,
      scoreItems,
      learnedFacts: [
        SHOWN,
        QUOTE_PENDING,
        learnedFact({ questionId: 'SWITCH_INTENT', decision: 'HIDDEN' }),
      ],
    });
    expect(groups.map((group) => group.key)).toEqual(['company', 'fit', 'learned', 'check']);
    const learned = groups[2];
    expect(learned.label).toBe('통화로 알아낸 것');
    expect(learned.tone).toBe('staff');
    expect(learned.lines).toEqual([
      {
        text: '지금 도금 방식',
        strong: '외주 줌',
        note: '담당자 확인 · 11/7 통화',
        record: { recordKind: 'OUTCOME', recordId: 'outcome-1107', label: '기록' },
      },
    ]);
  });

  it('Given 올린 것이 없음(결정 전만 있음) When 갈래를 만들면 Then "통화로 알아낸 것" 갈래가 없고 "확인할 점"은 통화 답과 무관하게 그대로다', () => {
    const base = { header, processLinks: [], evidence, scoreItems };
    const without = glanceGroupsOf(base);
    const withPending = glanceGroupsOf({ ...base, learnedFacts: [QUOTE_PENDING] });
    expect(withPending.some((group) => group.key === 'learned')).toBe(false);
    expect(withPending).toEqual(without);
    // 올린 답이 있어도 "확인할 점" 줄은 바뀌지 않는다(확인 질문은 원래 한눈에에 없다).
    const withShown = glanceGroupsOf({ ...base, learnedFacts: [SHOWN] });
    const check = without.find((group) => group.key === 'check');
    expect(check?.lines.map((line) => line.text)).toEqual(['납품 산업이 거산 소개서와 다릅니다.']);
    expect(withShown.find((group) => group.key === 'check')).toEqual(check);
  });

  it('Given 담당자가 고친 답 · 짧은 이름이 없는 답 · 메모에서 올린 글 When 줄을 만들면 Then 고친 값 · 질문 글 · 글 그대로가 한 줄씩이고 메모 줄은 "메모"로 잇는다', () => {
    const lines = learnedGlanceLines(
      [
        learnedFact({
          answerId: 'IN_HOUSE',
          answer: '직접 함',
          corrected: true,
          decision: 'SHOWN',
        }),
        { ...SWITCH, keyword: null },
      ],
      [memoFact(), memoFact({ factKey: 'mfact-2', text: '납기 걱정', edited: true })],
    );
    expect(lines.map((line) => [line.text, line.strong, line.note, line.record?.label])).toEqual([
      ['지금 도금 방식', '직접 함', '담당자가 고침 · 11/7 통화', '기록'],
      ['외주처를 바꿀 생각이 있나요?', '있음', '담당자 확인 · 11/7 통화', '기록'],
      ['12월에 2호기 증설 예정', undefined, '담당자 확인 · 11/12 메모', '메모'],
      ['납기 걱정', undefined, '담당자가 고침 · 11/12 메모', '메모'],
    ]);
    expect(lines[2].record).toEqual({ recordKind: 'NOTE', recordId: 'note-1112', label: '메모' });
  });

  it('Given 올린 답 둘과 메모 글 하나 When 한눈에를 그리면 Then 연보라 이름표 "통화로 알아낸 것" 아래 줄마다 글이 보이고 "기록 ↓" · "메모 ↓"를 누르면 그 기록으로 가라고 알린다', async () => {
    const user = userEvent.setup();
    const onGoRecord = renderGlance({ learnedFacts: [SHOWN, SWITCH], memoFacts: [memoFact()] });
    const group = screen.getByTestId('glance-key-learned');
    expect(group).toHaveAttribute('data-tone', 'staff');
    // 색과 함께 이름표 글이 늘 있다.
    const label = within(group).getByText('통화로 알아낸 것');
    expect(label).toHaveStyle({ color: staffFact.label.fg });
    const lines = within(group).getAllByTestId('glance-key-line');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toHaveTextContent('지금 도금 방식 외주 줌 담당자 확인 · 11/7 통화 기록 ↓');
    expect(lines[1]).toHaveTextContent('외주처 바꿀 생각 있음 담당자 확인 · 11/7 통화 기록 ↓');
    expect(lines[2]).toHaveTextContent('12월에 2호기 증설 예정 담당자 확인 · 11/12 메모 메모 ↓');
    // 갈래 순서: 어떤 회사 → 맞는 점 → 통화로 알아낸 것 → 확인할 점.
    expect(
      Array.from(screen.getByTestId('glance-keys').children).map((node) =>
        node.getAttribute('data-testid'),
      ),
    ).toEqual(['glance-company', 'glance-key-fit', 'glance-key-learned', 'glance-key-check']);
    const links = within(group).getAllByTestId('glance-record-link');
    await user.click(links[0]);
    expect(onGoRecord).toHaveBeenLastCalledWith({
      recordKind: 'OUTCOME',
      recordId: 'outcome-1107',
    });
    await user.click(links[2]);
    expect(onGoRecord).toHaveBeenLastCalledWith({ recordKind: 'NOTE', recordId: 'note-1112' });
  });

  it('Given 올린 것이 네 줄 When 그리면 Then 앞 3줄만 보이고 "더 보기 1줄"로 편다(기존 갈래 규칙 그대로)', async () => {
    const user = userEvent.setup();
    renderGlance({
      learnedFacts: [SHOWN, SWITCH],
      memoFacts: [memoFact(), memoFact({ factKey: 'mfact-2', text: '납기 걱정' })],
    });
    const group = screen.getByTestId('glance-key-learned');
    expect(group).toHaveAttribute('data-lines', '4');
    expect(within(group).getAllByTestId('glance-key-line')).toHaveLength(GLANCE_LINES_SHOWN);
    const more = within(group).getByTestId('glance-key-more');
    expect(more).toHaveTextContent('더 보기 1줄');
    await user.click(more);
    expect(within(group).getAllByTestId('glance-key-line')).toHaveLength(4);
  });

  it('Given 올린 것이 없음 When 한눈에를 그리면 Then "통화로 알아낸 것" 갈래가 없다', () => {
    renderGlance({ learnedFacts: [QUOTE_PENDING], memoFacts: [] });
    expect(screen.queryByTestId('glance-key-learned')).not.toBeInTheDocument();
  });
});

describe('나. 한눈에 위 주황 알림 "아직 정하지 않은 것" (#997)', () => {
  function renderAlert(
    facts: LearnedFactView[],
    staff?: { staffKey: string | null; canRecord: boolean },
  ) {
    const onSaved = vi.fn();
    const onReload = vi.fn();
    const view = (list: LearnedFactView[]) =>
      frame(
        <PendingFactsAlert oppId="opp-1" facts={list} onSaved={onSaved} onReload={onReload} />,
        staff,
      );
    const utils = render(view(facts));
    return { onSaved, onReload, rerender: (list: LearnedFactView[]) => utils.rerender(view(list)) };
  }

  it('Given 결정 전인 것이 없음(모두 올림 · 안 올림) When 그리면 Then 알림이 없다', () => {
    renderAlert([SHOWN, learnedFact({ questionId: 'SWITCH_INTENT', decision: 'HIDDEN' })]);
    expect(screen.queryByTestId('pending-facts')).not.toBeInTheDocument();
  });

  it('Given 결정 전 1가지 When 그리면 Then "아직 정하지 않은 것 1가지 · 자료·견적 요청: 견적 요청 (11/25 메일)"과 그 줄의 [올리기][안 올림]이 보이고, [올리기]는 들은 답 · SHOWN을 보낸다', async () => {
    const user = userEvent.setup();
    const { onSaved } = renderAlert([SHOWN, QUOTE_PENDING]);
    const saved = [SHOWN, { ...QUOTE_PENDING, decision: 'SHOWN' as const }];
    mockedLearned.mockResolvedValue({ data: { learnedFacts: saved }, meta });
    const alert = screen.getByTestId('pending-facts');
    expect(alert).toHaveAttribute('data-count', '1');
    expect(screen.getByTestId('pending-facts-text')).toHaveTextContent(
      '통화로 알아낸 것 가운데 아직 정하지 않은 것 1가지가 있습니다 · 자료·견적 요청: 견적 요청 (11/25 메일)',
    );
    expect(screen.queryByTestId('pending-facts-toggle')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '자료·견적 요청 견적 요청 올리기' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(mockedLearned).toHaveBeenCalledWith(
      'opp-1',
      [{ questionId: 'QUOTE_REQUEST', answerId: 'QUOTE', decision: 'SHOWN' }],
      'park-lee',
    );
  });

  it('Given 결정 전 1가지 When [안 올림] Then 들은 답 · HIDDEN을 보낸다', async () => {
    const user = userEvent.setup();
    const { onSaved } = renderAlert([QUOTE_PENDING]);
    mockedLearned.mockResolvedValue({ data: { learnedFacts: [] }, meta });
    await user.click(screen.getByTestId('pending-fact-hide'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      { questionId: 'QUOTE_REQUEST', answerId: 'QUOTE', decision: 'HIDDEN' },
    ]);
  });

  it('Given 결정 전 여러 가지 When 그리면 Then 첫 줄 내용 + "외 1가지" + [모두 보기]가 보이고, 펴면 줄마다 [올리기][안 올림]으로 각각 정한다', async () => {
    const user = userEvent.setup();
    const pendingNow = learnedFact();
    const { onSaved, rerender } = renderAlert([pendingNow, QUOTE_PENDING]);
    expect(screen.getByTestId('pending-facts')).toHaveAttribute('data-count', '2');
    expect(screen.getByTestId('pending-facts-text')).toHaveTextContent(
      '아직 정하지 않은 것 2가지가 있습니다 · 지금 도금 방식: 외주 줌 (11/7 통화) 외 1가지',
    );
    // 접혀 있는 동안에는 줄별 단추가 없다.
    expect(screen.queryByTestId('pending-fact-show')).not.toBeInTheDocument();
    const toggle = screen.getByTestId('pending-facts-toggle');
    expect(toggle).toHaveTextContent('모두 보기');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    const rows = screen.getAllByTestId('pending-fact');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent('자료·견적 요청: 견적 요청 (11/25 메일)');
    const saved = [pendingNow, { ...QUOTE_PENDING, decision: 'HIDDEN' as const }];
    mockedLearned.mockResolvedValue({ data: { learnedFacts: saved }, meta });
    await user.click(within(rows[1]).getByTestId('pending-fact-hide'));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    // 그 줄만 보냈다.
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      { questionId: 'QUOTE_REQUEST', answerId: 'QUOTE', decision: 'HIDDEN' },
    ]);
    // 정한 줄은 빠지고, 하나 남으면 그 줄의 단추가 바로 보인다.
    rerender(saved);
    expect(screen.getByTestId('pending-facts')).toHaveAttribute('data-count', '1');
    expect(screen.queryByTestId('pending-facts-toggle')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '지금 도금 방식 외주 줌 올리기' })).toBeEnabled();
  });

  it('Given 그 사이 답이 바뀜(409) When [올리기] Then "그 사이 답이 바뀌었습니다"와 [다시 읽기]가 보이고 목록은 바뀌지 않는다', async () => {
    const user = userEvent.setup();
    const { onSaved, onReload } = renderAlert([QUOTE_PENDING]);
    mockedLearned.mockRejectedValue(
      new ApiError(409, {
        message: '그 사이 이 회사의 답이 바뀌었습니다.',
        nextAction: '',
        ref: 'r-1',
        kind: 'STALE_VALUE',
      }),
    );
    await user.click(screen.getByTestId('pending-fact-show'));
    const error = await screen.findByTestId('pending-facts-error');
    expect(error).toHaveTextContent('그 사이 답이 바뀌었습니다.');
    expect(onSaved).not.toHaveBeenCalled();
    await user.click(within(error).getByTestId('fact-reload'));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['보기 전용', { staffKey: 'viewer', canRecord: false }],
    ['담당자 미선택', { staffKey: null, canRecord: false }],
  ])(
    'Given %s When 그리면 Then 알림은 보이지만 [올리기] · [안 올림]을 누를 수 없고 "먼저 담당자를 고르세요"가 보인다',
    (_name, staff) => {
      renderAlert([QUOTE_PENDING], staff);
      expect(screen.getByTestId('pending-fact-show')).toBeDisabled();
      expect(screen.getByTestId('pending-fact-hide')).toBeDisabled();
      expect(screen.getByTestId('pending-facts-pick-staff')).toHaveTextContent(
        '먼저 담당자를 고르세요',
      );
      expect(mockedLearned).not.toHaveBeenCalled();
    },
  );
});
