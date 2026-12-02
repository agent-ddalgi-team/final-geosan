// 기업 상세 › 왜 이 회사인가 › "담당자가 확인한 것" 묶음(#997 시안 다 · 마 · 바).
// 요청 함수(postLearnedFacts · postMemoFacts)는 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다.
// 회사 · 사람 · 글은 지어낸 것이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../../api/client';
import { postLearnedFacts, postMemoFacts } from '../../../api/learnedFacts';
import type { ConfigUi, DetailHeader, EvidenceView, ScoreItemView } from '../../../api/types';
import detailFixture from '../../../test/fixtures/opportunity-detail-apjeong.json';
import { FACT_QUESTIONS, learnedFact, memoFact } from '../../../test/learnedFacts';
import { chipOf, chipValueOf } from '../../../test/chipOf';
import { FrameContext } from '../../frame/FrameContext';
import StaffFacts from '../StaffFacts';
import type { StaffFactsProps } from '../StaffFacts';
import WhyThisCompany from '../WhyThisCompany';

vi.mock('../../../api/learnedFacts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/learnedFacts')>()),
  postLearnedFacts: vi.fn(),
  postMemoFacts: vi.fn(),
}));

const mockedLearned = vi.mocked(postLearnedFacts);
const mockedMemo = vi.mocked(postMemoFacts);
const meta = { updatedAt: '2026-11-29T03:00:00Z' };
const config = {
  staff: [
    { key: 'park-lee', displayName: '영업 담당' },
    { key: 'kim-qa', displayName: '검수 담당' },
  ],
} as unknown as ConfigUi;

const SHOWN = learnedFact({
  decision: 'SHOWN',
  decidedAt: '2026-11-07T06:00:00Z',
  decidedBy: 'park-lee',
});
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
const CORRECTED = learnedFact({
  answerId: 'IN_HOUSE',
  answer: '직접 함',
  corrected: true,
  decision: 'SHOWN',
  decidedAt: '2026-11-29T02:00:00Z',
  decidedBy: 'kim-qa',
});

function renderFacts(
  props: Partial<StaffFactsProps> = {},
  staff: { staffKey: string | null; canRecord: boolean } = {
    staffKey: 'park-lee',
    canRecord: true,
  },
) {
  const handlers = {
    onLearnedSaved: vi.fn(),
    onMemoSaved: vi.fn(),
    onReload: vi.fn(),
    onGoRecord: vi.fn(),
  };
  const view = (next: Partial<StaffFactsProps> = {}) => (
    <FrameContext.Provider
      value={{
        config,
        ...staff,
        setStaffKey: () => {},
        setBannerMeta: () => {},
        setPageTitle: () => {},
      }}
    >
      <StaffFacts
        oppId="opp-1"
        learnedFacts={[]}
        memoFacts={[]}
        questions={FACT_QUESTIONS}
        {...handlers}
        {...props}
        {...next}
      />
    </FrameContext.Provider>
  );
  const utils = render(view());
  return { ...handlers, rerender: (next: Partial<StaffFactsProps>) => utils.rerender(view(next)) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedLearned.mockResolvedValue({ data: { learnedFacts: [] }, meta });
  mockedMemo.mockResolvedValue({ data: { memoFacts: [] }, meta });
});

describe('다. "담당자가 확인한 것" 묶음 그리기 (#997)', () => {
  it('Given 올린 것도 결정 전인 것도 없음 When 그리면 Then 묶음 자체가 없다', () => {
    renderFacts();
    expect(screen.queryByTestId('staff-facts')).not.toBeInTheDocument();
  });

  it('Given 올린 답 둘 When 그리면 Then 제목 띠 아래 줄마다 이름 · 값 · "11/7 통화 · 영업 담당" · [기록 보기 →] · 꼬리표 "담당자 확인" · [고치기] · [내리기]가 보인다', async () => {
    const user = userEvent.setup();
    const { onGoRecord } = renderFacts({ learnedFacts: [SHOWN, SWITCH] });
    expect(screen.getByTestId('staff-facts-title')).toHaveTextContent(
      '담당자가 확인한 것 통화 · 메일 · 대면에서 들은 것 · 출처는 그 기록',
    );
    const rows = screen.getAllByTestId('staff-fact');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByTestId('staff-fact-name')).toHaveTextContent(/^지금 도금 방식$/);
    expect(within(rows[0]).getByTestId('staff-fact-value')).toHaveTextContent(/^외주 줌$/);
    expect(within(rows[0]).getByTestId('staff-fact-source')).toHaveTextContent(
      /^11\/7 통화 · 영업 담당$/,
    );
    // 색만으로 가르지 않는다: 꼬리표 글이 늘 붙는다.
    expect(within(rows[0]).getByTestId('staff-fact-tag')).toHaveTextContent(/^담당자 확인$/);
    expect(
      within(rows[0]).getByRole('button', { name: '지금 도금 방식 외주 줌 수정' }),
    ).toBeEnabled();
    expect(
      within(rows[0]).getByRole('button', { name: '지금 도금 방식 외주 줌 내리기' }),
    ).toBeEnabled();
    expect(within(rows[1]).getByTestId('staff-fact-name')).toHaveTextContent(/^외주처 바꿀 생각$/);
    // [기록 보기 →]는 그 답을 들은 접촉 기록으로 간다.
    await user.click(within(rows[0]).getByTestId('staff-fact-record-link'));
    expect(onGoRecord).toHaveBeenCalledWith({ recordKind: 'OUTCOME', recordId: 'outcome-1107' });
  });

  it('Given 질문 파일에 짧은 이름이 없는 답 When 그리면 Then 이름 칸에 질문 글이 보인다', () => {
    renderFacts({ learnedFacts: [{ ...SHOWN, keyword: null }] });
    expect(screen.getByTestId('staff-fact-name')).toHaveTextContent(
      /^지금 도금은 어떻게 하나요\?$/,
    );
  });

  it('Given 담당자가 고친 답 When 그리면 Then 고친 값 · "담당자가 고침 · 11/29 · 검수 담당" · 꼬리표 "담당자가 고침"과, 아래 작은 글에 통화에서 들은 답과 [기록 보기 →]가 보인다', async () => {
    const user = userEvent.setup();
    const { onGoRecord } = renderFacts({ learnedFacts: [CORRECTED] });
    const row = screen.getByTestId('staff-fact');
    expect(within(row).getByTestId('staff-fact-value')).toHaveTextContent(/^직접 함$/);
    expect(within(row).getByTestId('staff-fact-source')).toHaveTextContent(
      /^담당자 수정 · 11\/29 · 검수 담당$/,
    );
    expect(within(row).getByTestId('staff-fact-tag')).toHaveTextContent(/^담당자 수정$/);
    expect(within(row).getByTestId('staff-fact-heard')).toHaveTextContent(
      '통화에서는 "외주 줌" (11/7 통화) 기록 보기',
    );
    await user.click(within(row).getByTestId('staff-fact-record-link'));
    expect(onGoRecord).toHaveBeenCalledWith({ recordKind: 'OUTCOME', recordId: 'outcome-1107' });
  });

  it('Given 메모에서 뽑아 올린 글 When 그리면 Then 글 · "11/12 메모 · 영업 담당" · [메모 보기 →] · 꼬리표가 보이고, 고쳐 쓴 글은 "담당자가 고침"이다', async () => {
    const user = userEvent.setup();
    const { onGoRecord } = renderFacts({
      memoFacts: [
        memoFact(),
        memoFact({
          factKey: 'mfact-2',
          text: '납기가 길다고 걱정함',
          sourceRecordKind: 'OUTCOME',
          sourceRecordId: 'outcome-1114',
          day: '2026-11-14',
          edited: true,
          staffName: null,
          staffKey: 'kim-qa',
        }),
      ],
    });
    const rows = screen.getAllByTestId('staff-fact');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('data-kind', 'MEMO');
    expect(within(rows[0]).getByTestId('staff-fact-value')).toHaveTextContent(
      /^12월에 2호기 증설 예정$/,
    );
    expect(within(rows[0]).getByTestId('staff-fact-source')).toHaveTextContent(
      /^11\/12 메모 · 영업 담당$/,
    );
    expect(within(rows[0]).getByTestId('staff-fact-tag')).toHaveTextContent(/^담당자 확인$/);
    // 접촉 기록의 한 줄 메모에서 온 글. 이름이 응답에 없으면 담당자 목록의 이름으로 읽는다.
    expect(within(rows[1]).getByTestId('staff-fact-source')).toHaveTextContent(
      /^11\/14 접촉 메모 · 검수 담당$/,
    );
    expect(within(rows[1]).getByTestId('staff-fact-tag')).toHaveTextContent(/^담당자 수정$/);
    await user.click(within(rows[1]).getByTestId('staff-fact-record-link'));
    expect(onGoRecord).toHaveBeenCalledWith({ recordKind: 'OUTCOME', recordId: 'outcome-1114' });
    expect(within(rows[0]).getByTestId('staff-fact-record-link')).toHaveTextContent('메모 보기');
  });

  it('Given 올리지 않은 답 When 그리면 Then 맨 아래 "올리지 않은 것 1가지"로 접혀 있고, 펴서 [올리기]를 누르면 들은 답으로 올린다', async () => {
    const user = userEvent.setup();
    const hidden = learnedFact({ decision: 'HIDDEN' });
    const { onLearnedSaved } = renderFacts({ learnedFacts: [SWITCH, hidden] });
    mockedLearned.mockResolvedValue({
      data: { learnedFacts: [SWITCH, { ...hidden, decision: 'SHOWN' }] },
      meta,
    });
    // 올린 줄만 목록에 있다.
    expect(screen.getAllByTestId('staff-fact')).toHaveLength(1);
    const toggle = screen.getByTestId('staff-facts-hidden-toggle');
    expect(toggle).toHaveTextContent('올리지 않은 것 1가지');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('staff-fact-hidden')).not.toBeInTheDocument();
    await user.click(toggle);
    expect(screen.getByTestId('staff-fact-hidden')).toHaveTextContent(
      '지금 도금 방식 외주 줌 (11/7 통화)',
    );
    await user.click(screen.getByTestId('staff-fact-show'));
    await waitFor(() => expect(onLearnedSaved).toHaveBeenCalledTimes(1));
    expect(mockedLearned).toHaveBeenCalledWith(
      'opp-1',
      [{ questionId: 'PLATING_NOW', answerId: 'OUTSOURCED', decision: 'SHOWN' }],
      'park-lee',
    );
  });

  it('Given 결정 전인 답만 있음 When 그리면 Then 묶음이 보이고 "아직 정하지 않은 것 1가지는 한눈에의 주황 줄에서 정합니다"만 있다(여기서는 정하지 않는다)', () => {
    renderFacts({ learnedFacts: [learnedFact()] });
    expect(screen.getByTestId('staff-facts')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-fact')).not.toBeInTheDocument();
    expect(screen.getByTestId('staff-facts-pending')).toHaveTextContent(
      '아직 정하지 않은 것 1가지는 위 "기업 개요"의 주황 줄에서 정합니다.',
    );
    expect(screen.queryByRole('button', { name: /올리기/ })).not.toBeInTheDocument();
  });

  it('Given 공식 근거 줄이 있는 "왜 이 회사인가" When 묶음을 붙이면 Then 공식 근거 줄(등급 · 근거 n건)은 그대로이고 묶음은 그 아래에 온다', () => {
    const evidence: EvidenceView[] = [
      {
        evidenceId: 'ev-1',
        sourceGrade: 'B',
        certainty: 'STRONG',
        isLlmProposed: false,
        quote: '볼트·너트 생산',
        sourceRef: '홈페이지 제품 안내 https://example.invalid/product',
        subject: 'PRODUCT',
      },
    ];
    const items: ScoreItemView[] = [
      {
        itemCode: 'NEW_PRODUCT',
        label: 'NEW_PRODUCT',
        state: 'CONFIRMED',
        weight: 10,
        summary: '볼트를 만든다고 밝혔습니다.',
        evidenceIds: ['ev-1'],
      },
    ];
    render(
      <FrameContext.Provider
        value={{
          config,
          staffKey: 'park-lee',
          canRecord: true,
          setStaffKey: () => {},
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <WhyThisCompany
          header={{
            ...(detailFixture.data.header as unknown as DetailHeader),
            pickReason: null,
            factoryProfile: null,
          }}
          reasons={{ reason: '', nextAction: '', questions: [] }}
          scoreItems={items}
          evidence={evidence}
          staffFacts={
            <StaffFacts
              oppId="opp-1"
              learnedFacts={[SHOWN]}
              memoFacts={[]}
              questions={FACT_QUESTIONS}
              onLearnedSaved={() => {}}
              onMemoSaved={() => {}}
              onGoRecord={() => {}}
            />
          }
        />
      </FrameContext.Provider>,
    );
    const section = screen.getByTestId('detail-reasons');
    const official = within(section).getAllByTestId('detail-reason-line');
    expect(official).toHaveLength(1);
    expect(within(official[0]).getByTestId('detail-reason-text')).toHaveTextContent(
      /^볼트를 만든다고 밝혔습니다\.$/,
    );
    expect(within(official[0]).getByTestId('detail-reason-grade')).toBeInTheDocument();
    expect(within(official[0]).getByTestId('detail-reason-evidence')).toBeInTheDocument();
    // 공식 근거 줄에는 담당자 꼬리표 · [고치기] · [내리기]가 없다.
    expect(within(official[0]).queryByTestId('staff-fact-tag')).not.toBeInTheDocument();
    const group = within(section).getByTestId('staff-facts');
    expect(
      official[0].compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(group).getAllByTestId('staff-fact')).toHaveLength(1);
  });
});

describe('마. [고치기] — 답은 다른 보기로 (#997)', () => {
  it('Given 올린 답 When [고치기]를 누르면 Then "무엇으로 고칠까요? 질문 글" + 그 질문의 보기(지금 값이 골라짐) + 안내가 펴지고, 같은 값이면 [고쳐서 올리기]를 누를 수 없다', async () => {
    const user = userEvent.setup();
    renderFacts({ learnedFacts: [SHOWN] });
    await user.click(screen.getByTestId('staff-fact-fix'));
    const panel = screen.getByTestId('staff-fact-fix-panel');
    expect(panel).toHaveTextContent('무엇으로 고칠까요? 지금 도금은 어떻게 하나요?');
    expect(
      within(screen.getByTestId('staff-fact-fix-options'))
        .getAllByRole('radio')
        .map((chip) => chip.textContent),
    ).toEqual(['직접 함', '외주 줌', '모름']);
    expect(chipValueOf('staff-fact-fix-options')).toBe('OUTSOURCED');
    expect(panel).toHaveTextContent(
      '기업 정보에 보이는 내용만 바뀝니다. 통화 기록의 답과 영업 단계 · 점수는 그대로입니다.',
    );
    expect(screen.getByTestId('staff-fact-fixing')).toHaveTextContent('수정 중');
    expect(screen.getByTestId('staff-fact-fix-save')).toBeDisabled();
    // [취소]는 저장 없이 닫는다.
    await user.click(screen.getByTestId('staff-fact-fix-cancel'));
    expect(screen.queryByTestId('staff-fact-fix-panel')).not.toBeInTheDocument();
    expect(mockedLearned).not.toHaveBeenCalled();
  });

  it('Given 다른 보기를 고름 When [고쳐서 올리기] Then 들은 답은 answerId에 그대로, 고른 보기는 correctedAnswerId로 보내고 칸이 닫힌다', async () => {
    const user = userEvent.setup();
    const { onLearnedSaved } = renderFacts({ learnedFacts: [SHOWN] });
    mockedLearned.mockResolvedValue({ data: { learnedFacts: [CORRECTED] }, meta });
    await user.click(screen.getByTestId('staff-fact-fix'));
    await user.click(chipOf('staff-fact-fix-options', '직접 함'));
    await user.click(screen.getByTestId('staff-fact-fix-save'));
    await waitFor(() => expect(onLearnedSaved).toHaveBeenCalledWith([CORRECTED]));
    expect(mockedLearned).toHaveBeenCalledWith(
      'opp-1',
      [
        {
          questionId: 'PLATING_NOW',
          answerId: 'OUTSOURCED',
          decision: 'SHOWN',
          correctedAnswerId: 'IN_HOUSE',
        },
      ],
      'park-lee',
    );
    expect(screen.queryByTestId('staff-fact-fix-panel')).not.toBeInTheDocument();
  });

  it('Given 이미 고친 답 When 들은 답과 같은 보기를 다시 골라 [고쳐서 올리기] Then "들은 답으로 되돌립니다"가 보이고 correctedAnswerId 없이 SHOWN만 보낸다(고침 되돌리기)', async () => {
    const user = userEvent.setup();
    renderFacts({ learnedFacts: [CORRECTED] });
    await user.click(screen.getByTestId('staff-fact-fix'));
    // 지금 보이는 값(고친 보기)이 골라져 있다.
    expect(chipValueOf('staff-fact-fix-options')).toBe('IN_HOUSE');
    await user.click(chipOf('staff-fact-fix-options', '외주 줌'));
    expect(screen.getByTestId('staff-fact-fix-back')).toHaveTextContent(
      '통화에서 들은 답으로 되돌립니다.',
    );
    await user.click(screen.getByTestId('staff-fact-fix-save'));
    await waitFor(() => expect(mockedLearned).toHaveBeenCalledTimes(1));
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      { questionId: 'PLATING_NOW', answerId: 'OUTSOURCED', decision: 'SHOWN' },
    ]);
  });

  it('Given 이미 고친 답 When 또 다른 보기로 고치면 Then answerId는 여전히 들은 답이다(고친 값이 아니다)', async () => {
    const user = userEvent.setup();
    renderFacts({ learnedFacts: [CORRECTED] });
    await user.click(screen.getByTestId('staff-fact-fix'));
    await user.click(chipOf('staff-fact-fix-options', '모름'));
    await user.click(screen.getByTestId('staff-fact-fix-save'));
    await waitFor(() => expect(mockedLearned).toHaveBeenCalledTimes(1));
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      {
        questionId: 'PLATING_NOW',
        answerId: 'OUTSOURCED',
        decision: 'SHOWN',
        correctedAnswerId: 'UNKNOWN',
      },
    ]);
  });

  it('Given 꼬리 질문 묶음을 못 읽음 When 그리면 Then 답 [고치기]를 누를 수 없고 이유를 알린다([내리기]는 된다)', () => {
    renderFacts({ learnedFacts: [SHOWN], questions: null, questionsFailed: true });
    expect(screen.getByTestId('staff-fact-fix')).toBeDisabled();
    expect(screen.getByTestId('staff-fact-lower')).toBeEnabled();
    expect(screen.getByTestId('staff-facts-fix-blocked')).toHaveTextContent(
      '질문 목록을 불러오지 못해 답변을 수정할 수 없습니다. 화면을 새로고침해 주세요.',
    );
  });

  it('Given 꼬리 질문 묶음을 아직 받는 중 When 그리면 Then [고치기]만 잠깐 눌리지 않고 실패 안내는 없다', () => {
    renderFacts({ learnedFacts: [SHOWN], questions: null });
    expect(screen.getByTestId('staff-fact-fix')).toBeDisabled();
    expect(screen.queryByTestId('staff-facts-fix-blocked')).not.toBeInTheDocument();
  });

  it('Given 고친 보기를 서버가 거부(400) When [고쳐서 올리기] Then 서버가 준 이유를 그 자리에 보이고 칸은 열린 채 남는다', async () => {
    const user = userEvent.setup();
    const { onLearnedSaved } = renderFacts({ learnedFacts: [SHOWN] });
    mockedLearned.mockRejectedValue(
      new ApiError(400, {
        message: '올릴 수 없는 항목이 있습니다.',
        nextAction: '',
        ref: 'r-1',
        fields: [
          {
            path: 'decisions[0].correctedAnswerId',
            message: '그 질문에 없는 보기입니다. 화면을 새로 고쳐 주세요.',
          },
        ],
      }),
    );
    await user.click(screen.getByTestId('staff-fact-fix'));
    await user.click(chipOf('staff-fact-fix-options', '모름'));
    await user.click(screen.getByTestId('staff-fact-fix-save'));
    expect(await screen.findByTestId('staff-facts-error')).toHaveTextContent(
      '저장하지 못했습니다. (그 질문에 없는 보기입니다. 화면을 새로 고쳐 주세요.)',
    );
    expect(screen.getByTestId('staff-fact-fix-panel')).toBeInTheDocument();
    expect(onLearnedSaved).not.toHaveBeenCalled();
  });
});

describe('마. [고치기] — 메모에서 온 글은 고쳐 쓴다 (#997)', () => {
  it('Given 올린 메모 글 When [고치기] Then 지금 글이 채워진 입력 칸과 글자 수가 보이고, 고쳐서 올리면 factKey · 바꾼 글 · 처음 근거 · SHOWN을 보낸다', async () => {
    const user = userEvent.setup();
    const fact = memoFact();
    const { onMemoSaved } = renderFacts({ memoFacts: [fact] });
    const saved = { ...fact, text: '12월에 2호기 증설 확정', edited: true };
    mockedMemo.mockResolvedValue({ data: { memoFacts: [saved] }, meta });
    await user.click(screen.getByTestId('staff-fact-fix'));
    const input = screen.getByTestId('staff-fact-fix-input');
    expect(input).toHaveValue('12월에 2호기 증설 예정');
    expect(input).toHaveAttribute('maxlength', '100');
    expect(screen.getByTestId('staff-fact-fix-counter')).toHaveTextContent('14 / 100자');
    // 글이 그대로면 고칠 것이 없다.
    expect(screen.getByTestId('staff-fact-fix-save')).toBeDisabled();
    await user.clear(input);
    await user.type(input, '12월에 2호기 증설 확정');
    await user.click(screen.getByTestId('staff-fact-fix-save'));
    await waitFor(() => expect(onMemoSaved).toHaveBeenCalledWith([saved]));
    expect(mockedMemo).toHaveBeenCalledWith(
      'opp-1',
      [
        {
          factKey: 'mfact-1',
          text: '12월에 2호기 증설 확정',
          sourceRecordKind: 'NOTE',
          sourceRecordId: 'note-1112',
          decision: 'SHOWN',
        },
      ],
      'park-lee',
    );
    expect(screen.queryByTestId('staff-fact-fix-panel')).not.toBeInTheDocument();
  });

  it('Given 고쳐 쓰는 글에 전화번호가 있음 When 적으면 Then 누르기 전에 알리고 [고쳐서 올리기]를 누를 수 없다(요청 0건)', async () => {
    const user = userEvent.setup();
    renderFacts({ memoFacts: [memoFact()] });
    await user.click(screen.getByTestId('staff-fact-fix'));
    const input = screen.getByTestId('staff-fact-fix-input');
    await user.clear(input);
    await user.type(input, '담당 과장 010-0000-0000 으로 연락');
    expect(screen.getByTestId('staff-fact-fix-contact')).toHaveTextContent(
      '전화번호나 이메일이 들어 있어 올릴 수 없습니다. 지우고 올려 주세요.',
    );
    expect(screen.getByTestId('staff-fact-fix-save')).toBeDisabled();
    // 글을 다 지워도 올릴 수 없다.
    await user.clear(input);
    expect(screen.getByTestId('staff-fact-fix-empty')).toHaveTextContent('글을 적어 주세요.');
    expect(screen.getByTestId('staff-fact-fix-save')).toBeDisabled();
    expect(mockedMemo).not.toHaveBeenCalled();
  });
});

describe('바. [내리기] (#997)', () => {
  it('Given 올린 답 When [내리기] Then 되묻지 않고 들은 답 · HIDDEN을 보낸다', async () => {
    const user = userEvent.setup();
    const { onLearnedSaved } = renderFacts({ learnedFacts: [CORRECTED] });
    const lowered = learnedFact({ decision: 'HIDDEN' });
    mockedLearned.mockResolvedValue({ data: { learnedFacts: [lowered] }, meta });
    await user.click(screen.getByTestId('staff-fact-lower'));
    await waitFor(() => expect(onLearnedSaved).toHaveBeenCalledWith([lowered]));
    // 고친 줄이어도 answerId는 들은 답이고 고친 값은 싣지 않는다.
    expect(mockedLearned).toHaveBeenCalledWith(
      'opp-1',
      [{ questionId: 'PLATING_NOW', answerId: 'OUTSOURCED', decision: 'HIDDEN' }],
      'park-lee',
    );
  });

  it('Given 올린 메모 글 When [내리기] Then factKey · HIDDEN을 보내고, 목록에서 빠진 그 자리에 "내렸습니다 [되돌리기]"가 보이며 되돌리면 같은 factKey로 다시 올린다', async () => {
    const user = userEvent.setup();
    const fact = memoFact();
    const { onMemoSaved, rerender } = renderFacts({ memoFacts: [fact] });
    await user.click(screen.getByTestId('staff-fact-lower'));
    await waitFor(() => expect(onMemoSaved).toHaveBeenCalledWith([]));
    expect(mockedMemo.mock.calls[0][1]).toEqual([
      {
        factKey: 'mfact-1',
        text: '12월에 2호기 증설 예정',
        sourceRecordKind: 'NOTE',
        sourceRecordId: 'note-1112',
        decision: 'HIDDEN',
      },
    ]);
    // 서버 목록에서는 사라졌다(상세 화면이 응답의 목록으로 바꿔 넘긴다).
    rerender({ memoFacts: [] });
    expect(screen.queryByTestId('staff-fact')).not.toBeInTheDocument();
    const lowered = screen.getByTestId('staff-fact-lowered');
    expect(lowered).toHaveTextContent('내렸습니다 · 12월에 2호기 증설 예정');
    mockedMemo.mockResolvedValue({ data: { memoFacts: [fact] }, meta });
    await user.click(within(lowered).getByTestId('staff-fact-restore'));
    await waitFor(() => expect(mockedMemo).toHaveBeenCalledTimes(2));
    expect(mockedMemo.mock.calls[1][1]).toEqual([
      {
        factKey: 'mfact-1',
        text: '12월에 2호기 증설 예정',
        sourceRecordKind: 'NOTE',
        sourceRecordId: 'note-1112',
        decision: 'SHOWN',
      },
    ]);
    rerender({ memoFacts: [fact] });
    expect(screen.queryByTestId('staff-fact-lowered')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('staff-fact')).toHaveLength(1);
  });

  it('Given 내리기가 실패 When [내리기] Then 이유를 알리고 줄은 그대로이며 [되돌리기]는 없다', async () => {
    const user = userEvent.setup();
    const { onMemoSaved } = renderFacts({ memoFacts: [memoFact()] });
    mockedMemo.mockRejectedValue(new Error('network'));
    await user.click(screen.getByTestId('staff-fact-lower'));
    expect(await screen.findByTestId('staff-facts-error')).toHaveTextContent(
      '저장하지 못했습니다.',
    );
    expect(screen.getAllByTestId('staff-fact')).toHaveLength(1);
    expect(screen.queryByTestId('staff-fact-lowered')).not.toBeInTheDocument();
    expect(onMemoSaved).not.toHaveBeenCalled();
  });
});

describe('그 사이 답이 바뀜 · 권한 (#997)', () => {
  it('Given 그 사이 답이 바뀜(409 STALE_VALUE) When [내리기] Then "그 사이 답이 바뀌었습니다"와 [다시 읽기]가 보이고, 누르면 상세를 다시 읽게 알린다', async () => {
    const user = userEvent.setup();
    const { onReload, onLearnedSaved } = renderFacts({ learnedFacts: [SHOWN] });
    mockedLearned.mockRejectedValue(
      new ApiError(409, {
        message: '그 사이 이 회사의 답이 바뀌었습니다.',
        nextAction: '화면을 새로 고쳐 지금 알아낸 것을 확인해 주세요.',
        ref: 'r-2',
        kind: 'STALE_VALUE',
      }),
    );
    await user.click(screen.getByTestId('staff-fact-lower'));
    const alert = await screen.findByTestId('staff-facts-error');
    expect(alert).toHaveTextContent('그 사이 답이 바뀌었습니다.');
    expect(alert).toHaveAttribute('data-stale', 'true');
    expect(onLearnedSaved).not.toHaveBeenCalled();
    await user.click(within(alert).getByTestId('fact-reload'));
    expect(onReload).toHaveBeenCalledTimes(1);
    // 다시 읽게 한 뒤에는 알림 줄을 지운다(다시 읽은 값 위에 옛 알림이 남지 않게).
    expect(screen.queryByTestId('staff-facts-error')).not.toBeInTheDocument();
  });

  it.each([
    ['보기 전용', { staffKey: 'viewer', canRecord: false }],
    ['담당자 미선택', { staffKey: null, canRecord: false }],
  ])(
    'Given %s When 그리면 Then [고치기] · [내리기] · [올리기]를 누를 수 없고 "먼저 담당자를 고르세요"가 보인다',
    async (_name, staff) => {
      const user = userEvent.setup();
      renderFacts(
        {
          learnedFacts: [SHOWN, learnedFact({ questionId: 'SWITCH_INTENT', decision: 'HIDDEN' })],
          memoFacts: [memoFact()],
        },
        staff,
      );
      for (const button of screen.getAllByTestId('staff-fact-fix')) expect(button).toBeDisabled();
      for (const button of screen.getAllByTestId('staff-fact-lower')) expect(button).toBeDisabled();
      await user.click(screen.getByTestId('staff-facts-hidden-toggle'));
      expect(screen.getByTestId('staff-fact-show')).toBeDisabled();
      expect(screen.getByTestId('staff-facts-pick-staff')).toHaveTextContent(
        '먼저 담당자를 선택해 주세요.',
      );
      // 읽는 것(기록 보기)은 된다.
      expect(screen.getAllByTestId('staff-fact-record-link')).toHaveLength(2);
      expect(mockedLearned).not.toHaveBeenCalled();
      expect(mockedMemo).not.toHaveBeenCalled();
    },
  );
});
