// 메모 읽기의 "알아낸 것"(#997 2단계, PM 결정 2026-11-29): 제안 가운데 종류 FACT(메모에서 새로 알게 된 사실)는
// 값을 바꾸는 제안과 따로 그리고, [올리기]를 눌렀을 때만 새 창구(POST /memo-facts)로 저장한다.
// FACT 줄이 기존 [반영] 창구(영업 기록 · 산업군 저장)로 가는 일이 없어야 한다.
// 요청 함수는 가짜로 바꾼 확인이며 실제 서버 · 실제 AI 연결 확인이 아니다. 메모 속 글은 지어낸 것이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { postMemoRead } from '../../../api/assistant';
import type { MemoProposal, MemoReadAnswer } from '../../../api/assistant';
import { ApiError, getActivity, postIndustries, postNote, postOutcome } from '../../../api/client';
import { postMemoFacts } from '../../../api/learnedFacts';
import type { ConfigUi, OutcomeRecord } from '../../../api/types';
import { memoFact } from '../../../test/learnedFacts';
import { FrameContext } from '../../frame/FrameContext';
import MemoRead from '../MemoRead';
import type { MemoTarget } from '../MemoRead';

vi.mock('../../../api/assistant', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/assistant')>()),
  postMemoRead: vi.fn(),
}));
vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  getActivity: vi.fn(),
  postIndustries: vi.fn(),
  postNote: vi.fn(),
  postOutcome: vi.fn(),
}));
vi.mock('../../../api/learnedFacts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/learnedFacts')>()),
  postMemoFacts: vi.fn(),
}));

const mockedRead = vi.mocked(postMemoRead);
const mockedFacts = vi.mocked(postMemoFacts);
const mockedOutcome = vi.mocked(postOutcome);
const mockedIndustries = vi.mocked(postIndustries);
const mockedNote = vi.mocked(postNote);
const mockedActivity = vi.mocked(getActivity);

const ON = {
  assistant: { enabled: true, questionMaxLength: 300 },
  records: { noteMaxLength: 200 },
} as unknown as ConfigUi;
const NOTE: MemoTarget = { recordKind: 'NOTE', recordId: 'note-1' };
const IN_PROGRESS: OutcomeRecord = {
  version: 2,
  updatedBy: 'park-lee',
  updatedAt: '2026-11-14T02:00:00Z',
  status: 'IN_PROGRESS',
};
const meta = { updatedAt: '2026-11-29T03:00:00Z', hasVirtualData: true };

/** 서버가 주는 모양 그대로: FACT는 values · before · after가 빈 배열이고 date는 null이다. */
function fact(text: string, quote: string): MemoProposal {
  return { kind: 'FACT', text, quote, values: [], before: [], after: [], date: null };
}
const PROCESS: MemoProposal = {
  kind: 'PROCESS',
  text: null,
  values: ['NICKEL_PLATING'],
  before: ['아연도금'],
  after: ['니켈도금'],
  date: null,
  quote: '니켈도금으로 바꾸고 싶다고 함',
};
const SCHEDULE: MemoProposal = {
  kind: 'NEXT_SCHEDULE',
  text: null,
  values: ['SEND_MATERIAL'],
  before: [],
  after: ['자료 보내기'],
  date: '2026-12-02',
  quote: '다음 주 화요일에 자료',
};
const EXPAND = fact('12월에 2호기 증설 예정', '12월에 2호기 들어온다고 함');
const CLAIM = fact('지금 외주처 납기 불만', '지금 업체가 납기를 자주 어긴다고');
const VOLUME = fact('월 3톤 물량', '한 달에 3톤쯤 나간다고');

function answerOf(proposals: MemoProposal[]): MemoReadAnswer {
  return {
    summary: '설비를 늘릴 계획이고 외주처에 불만이 있음',
    proposals,
    aiGenerated: true,
    removedNames: 0,
    removedContacts: 0,
  };
}

async function openWith(
  proposals: MemoProposal[],
  options: {
    target?: MemoTarget;
    staff?: { staffKey: string | null; canRecord: boolean };
  } = {},
) {
  const user = userEvent.setup();
  const onApplied = vi.fn();
  const onFactsSaved = vi.fn();
  mockedRead.mockResolvedValue({ data: answerOf(proposals), meta });
  render(
    <FrameContext.Provider
      value={{
        config: ON,
        ...(options.staff ?? { staffKey: 'park-lee', canRecord: true }),
        setStaffKey: () => {},
        setBannerMeta: () => {},
        setPageTitle: () => {},
      }}
    >
      <MemoRead
        oppId="opp-1"
        target={options.target ?? NOTE}
        outcome={IN_PROGRESS}
        processQuestionId="CONFIRM_PROCESS"
        onApplied={onApplied}
        onFactsSaved={onFactsSaved}
      />
    </FrameContext.Provider>,
  );
  await user.click(screen.getByTestId('memo-read-button'));
  await waitFor(() => expect(screen.getByTestId('memo-read-answer')).toBeInTheDocument());
  return { user, onApplied, onFactsSaved };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedFacts.mockResolvedValue({ data: { memoFacts: [memoFact()] }, meta });
  mockedOutcome.mockResolvedValue({
    data: { version: 3, updatedBy: 'park-lee', updatedAt: meta.updatedAt, status: 'IN_PROGRESS' },
    meta,
  });
});

describe('메모 읽기 › 알아낸 것 줄 그리기 (#997)', () => {
  it('Given 알아낸 것이 0개 When 읽으면 Then "알아낸 것" 묶음이 없고 기존 제안은 전과 같다', async () => {
    await openWith([PROCESS]);
    expect(screen.queryByTestId('memo-read-facts')).not.toBeInTheDocument();
    expect(screen.getByTestId('memo-read-proposal-PROCESS')).toHaveTextContent(
      "공정: 아연도금 → 니켈도금(메모: '니켈도금으로 바꾸고 싶다고 함')반영",
    );
  });

  it('Given 알아낸 것 1개뿐 When 읽으면 Then 글 + 근거 구절 + [고쳐 쓰기][올리기][안 올림]이 보이고, "undefined"나 [반영] 단추는 어디에도 없다', async () => {
    await openWith([EXPAND]);
    const group = screen.getByTestId('memo-read-facts');
    expect(within(group).getByTestId('memo-read-facts-title')).toHaveTextContent(/^알아낸 것$/);
    const rows = within(group).getAllByTestId('memo-read-fact');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByTestId('memo-read-fact-text')).toHaveTextContent(
      "12월에 2호기 증설 예정 (메모: '12월에 2호기 들어온다고 함')",
    );
    expect(
      within(rows[0]).getByRole('button', { name: '12월에 2호기 증설 예정 올리기' }),
    ).toBeEnabled();
    expect(
      within(rows[0]).getByRole('button', { name: '12월에 2호기 증설 예정 안 올림' }),
    ).toBeEnabled();
    expect(
      within(rows[0]).getByRole('button', { name: '12월에 2호기 증설 예정 고쳐 쓰기' }),
    ).toBeEnabled();
    // 전에는 FACT를 몰라 "undefined: →"와 [반영]을 그렸다.
    const answer = screen.getByTestId('memo-read-answer');
    expect(answer).not.toHaveTextContent('undefined');
    expect(within(answer).queryByRole('button', { name: '반영' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('memo-read-proposal-FACT')).not.toBeInTheDocument();
    // 알아낸 것이 있으면 "바꿀 것은 읽지 못했습니다"는 제안이 하나도 없을 때의 글이라 보이지 않는다.
    expect(screen.queryByTestId('memo-read-empty')).not.toBeInTheDocument();
  });

  it('Given 알아낸 것 3개가 기존 제안과 섞인 순서로 옴 When 읽으면 Then 기존 제안은 제 자리(반영 줄), 알아낸 것은 묶음 안에 받은 순서대로 3줄이다', async () => {
    await openWith([EXPAND, PROCESS, CLAIM, SCHEDULE, VOLUME]);
    // 값을 바꾸는 제안 둘은 전과 같은 줄 · 같은 [반영].
    expect(screen.getByTestId('memo-read-apply-PROCESS')).toBeInTheDocument();
    expect(screen.getByTestId('memo-read-proposal-NEXT_SCHEDULE')).toHaveTextContent(
      "다음 일정: 12/2 자료 보내기(메모: '다음 주 화요일에 자료')반영",
    );
    expect(screen.getAllByRole('button', { name: '반영' })).toHaveLength(2);
    const group = screen.getByTestId('memo-read-facts');
    expect(
      within(group)
        .getAllByTestId('memo-read-fact')
        .map((row) => within(row).getByTestId('memo-read-fact-text').textContent),
    ).toEqual([
      "12월에 2호기 증설 예정 (메모: '12월에 2호기 들어온다고 함')",
      "지금 외주처 납기 불만 (메모: '지금 업체가 납기를 자주 어긴다고')",
      "월 3톤 물량 (메모: '한 달에 3톤쯤 나간다고')",
    ]);
    // 묶음 안에는 [반영]이 없고, 반영 줄에는 [올리기]가 없다.
    expect(within(group).queryByRole('button', { name: '반영' })).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('memo-read-proposal-PROCESS')).queryByRole('button', {
        name: /올리기/,
      }),
    ).not.toBeInTheDocument();
  });
});

describe('메모 읽기 › 알아낸 것 [올리기] · [안 올림] · [고쳐 쓰기] (#997)', () => {
  it('Given 메모(NOTE)를 읽음 When [올리기] Then 글 · 읽은 메모의 종류와 번호 · SHOWN을 새 창구로 보내고 그 줄만 "올렸습니다 · 기업 정보에 보임"으로 바뀐다', async () => {
    const { user, onFactsSaved, onApplied } = await openWith([EXPAND, CLAIM]);
    const rows = screen.getAllByTestId('memo-read-fact');
    await user.click(within(rows[0]).getByTestId('memo-read-fact-show'));
    await waitFor(() =>
      expect(within(rows[0]).getByTestId('memo-read-fact-shown')).toHaveTextContent(
        '올렸습니다 · 기업 정보에 보임',
      ),
    );
    expect(mockedFacts).toHaveBeenCalledTimes(1);
    expect(mockedFacts).toHaveBeenCalledWith(
      'opp-1',
      [
        {
          text: '12월에 2호기 증설 예정',
          sourceRecordKind: 'NOTE',
          sourceRecordId: 'note-1',
          decision: 'SHOWN',
        },
      ],
      'park-lee',
    );
    // 응답의 목록을 상세에 알린다(기업 정보가 바로 바뀐다).
    expect(onFactsSaved).toHaveBeenCalledWith([memoFact()]);
    // 줄마다 상태를 따로 든다: 다른 줄은 그대로 [올리기]를 기다린다.
    expect(within(rows[1]).getByTestId('memo-read-fact-show')).toBeEnabled();
    expect(within(rows[1]).queryByTestId('memo-read-fact-shown')).not.toBeInTheDocument();
    expect(within(rows[0]).queryByTestId('memo-read-fact-show')).not.toBeInTheDocument();
    expect(onApplied).not.toHaveBeenCalled();
  });

  it('Given 접촉 기록의 한 줄 메모(OUTCOME)를 읽음 When [올리기] Then 활동 이력에서 찾은 그 접촉의 기록 번호를 근거로 보낸다', async () => {
    mockedActivity.mockResolvedValue({
      data: [
        {
          at: '2026-11-29T02:00:00Z',
          actor: 'park-lee',
          kind: 'CONTACT_ATTEMPT',
          summary: '접촉',
          recordId: 'outcome-9',
          recordKind: 'OUTCOME',
          cancelled: false,
        },
      ],
      meta,
    });
    const { user } = await openWith([EXPAND], {
      target: { recordKind: 'OUTCOME', savedAt: '2026-11-29T02:00:00Z' },
    });
    expect(mockedRead).toHaveBeenCalledWith('opp-1', 'OUTCOME', 'outcome-9', 'park-lee');
    await user.click(screen.getByTestId('memo-read-fact-show'));
    await waitFor(() => expect(mockedFacts).toHaveBeenCalledTimes(1));
    expect(mockedFacts.mock.calls[0][1]).toEqual([
      {
        text: '12월에 2호기 증설 예정',
        sourceRecordKind: 'OUTCOME',
        sourceRecordId: 'outcome-9',
        decision: 'SHOWN',
      },
    ]);
  });

  it('Given 알아낸 것 줄 When [안 올림] Then 저장 없이(요청 0건) 그 줄만 닫히고, 다 닫으면 묶음도 사라진다', async () => {
    const { user, onFactsSaved } = await openWith([EXPAND, CLAIM]);
    await user.click(screen.getByRole('button', { name: '12월에 2호기 증설 예정 안 올림' }));
    const rows = screen.getAllByTestId('memo-read-fact');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('지금 외주처 납기 불만');
    await user.click(within(rows[0]).getByTestId('memo-read-fact-hide'));
    expect(screen.queryByTestId('memo-read-facts')).not.toBeInTheDocument();
    expect(mockedFacts).not.toHaveBeenCalled();
    expect(onFactsSaved).not.toHaveBeenCalled();
  });

  it('Given [고쳐 쓰기]로 글을 다듬음 When [올리기] Then 고친 글을 보내고 올린 줄에 고친 글이 보인다', async () => {
    const { user } = await openWith([EXPAND]);
    await user.click(screen.getByTestId('memo-read-fact-edit'));
    const input = screen.getByTestId('memo-read-fact-input');
    expect(input).toHaveValue('12월에 2호기 증설 예정');
    expect(input).toHaveAttribute('maxlength', '100');
    await user.clear(input);
    await user.type(input, '  12월에 2호기 증설 확정  ');
    expect(screen.getByTestId('memo-read-fact-counter')).toHaveTextContent('18 / 100자');
    await user.click(screen.getByTestId('memo-read-fact-show'));
    await waitFor(() => expect(mockedFacts).toHaveBeenCalledTimes(1));
    // 앞뒤 빈칸은 떼고 보낸다(서버도 떼고 저장한다).
    expect(mockedFacts.mock.calls[0][1][0].text).toBe('12월에 2호기 증설 확정');
    expect(await screen.findByTestId('memo-read-fact-shown')).toBeInTheDocument();
    expect(screen.getByTestId('memo-read-fact-text')).toHaveTextContent('12월에 2호기 증설 확정');
    expect(screen.queryByTestId('memo-read-fact-input')).not.toBeInTheDocument();
  });

  it('Given 고쳐 쓴 글에 전화번호가 있거나 글이 비어 있음 When 그리면 Then 누르기 전에 알리고 [올리기]를 누를 수 없다(요청 0건)', async () => {
    const { user } = await openWith([EXPAND]);
    await user.click(screen.getByTestId('memo-read-fact-edit'));
    const input = screen.getByTestId('memo-read-fact-input');
    await user.clear(input);
    expect(screen.getByTestId('memo-read-fact-empty')).toHaveTextContent('올릴 글을 적어 주세요.');
    expect(screen.getByTestId('memo-read-fact-show')).toBeDisabled();
    await user.type(input, '구매 담당 02-000-0000');
    expect(screen.getByTestId('memo-read-fact-contact')).toHaveTextContent(
      '전화번호나 이메일이 들어 있어 올릴 수 없습니다. 지우고 올려 주세요.',
    );
    expect(screen.getByTestId('memo-read-fact-show')).toBeDisabled();
    expect(mockedFacts).not.toHaveBeenCalled();
  });

  it('Given 글에 지운 자리 표시([이름])가 남아 있음 When 그리면 Then 다듬으라는 안내가 보이고 [올리기]는 막지 않는다', async () => {
    await openWith([fact('[이름] 과장이 12월 증설을 맡음', '[이름] 과장이 12월 증설 담당')]);
    expect(screen.getByTestId('memo-read-fact-marked')).toHaveTextContent(
      '지운 자리 표시([이름] 등)가 남아 있습니다. [고쳐 쓰기]로 다듬어 올릴 수 있습니다.',
    );
    expect(screen.getByTestId('memo-read-fact-show')).toBeEnabled();
  });

  it('Given 서버가 올리기를 거부(400 "이미 올린 글입니다.") When [올리기] Then 그 줄에 서버가 준 이유를 보이고 [올리기]로 남는다(성공처럼 넘기지 않는다)', async () => {
    const { user, onFactsSaved } = await openWith([EXPAND, CLAIM]);
    mockedFacts.mockRejectedValue(
      new ApiError(400, {
        message: '올릴 수 없는 항목이 있습니다.',
        nextAction: '',
        ref: 'r-1',
        fields: [{ path: 'items[0].text', message: '이미 올린 글입니다.' }],
      }),
    );
    const rows = screen.getAllByTestId('memo-read-fact');
    await user.click(within(rows[0]).getByTestId('memo-read-fact-show'));
    expect(await within(rows[0]).findByTestId('memo-read-fact-error')).toHaveTextContent(
      '올리지 못했습니다. (이미 올린 글입니다.)',
    );
    expect(within(rows[0]).queryByTestId('memo-read-fact-shown')).not.toBeInTheDocument();
    expect(within(rows[0]).getByTestId('memo-read-fact-show')).toBeEnabled();
    // 다른 줄에는 오류가 없다.
    expect(within(rows[1]).queryByTestId('memo-read-fact-error')).not.toBeInTheDocument();
    expect(onFactsSaved).not.toHaveBeenCalled();
  });

  it.each([
    ['보기 전용', { staffKey: 'viewer', canRecord: false }],
    ['담당자 미선택', { staffKey: null, canRecord: false }],
  ])(
    'Given %s When 화면을 보면 Then [AI가 메모 읽기]를 누를 수 없어 알아낸 것도 받지 않는다',
    async (_name, staff) => {
      mockedRead.mockResolvedValue({ data: answerOf([EXPAND]), meta });
      render(
        <FrameContext.Provider
          value={{
            config: ON,
            ...staff,
            setStaffKey: () => {},
            setBannerMeta: () => {},
            setPageTitle: () => {},
          }}
        >
          <MemoRead
            oppId="opp-1"
            target={NOTE}
            outcome={IN_PROGRESS}
            processQuestionId="CONFIRM_PROCESS"
            onApplied={() => {}}
          />
        </FrameContext.Provider>,
      );
      expect(screen.getByTestId('memo-read-button')).toBeDisabled();
      expect(mockedRead).not.toHaveBeenCalled();
      expect(mockedFacts).not.toHaveBeenCalled();
    },
  );
});

describe('메모 읽기 › 알아낸 것은 기존 [반영] 창구로 가지 않는다 (#997)', () => {
  it('Given 알아낸 것과 다음 일정 제안이 함께 옴 When 알아낸 것을 모두 [올리기] Then 영업 기록 · 산업군 · 메모 저장 창구는 한 번도 불리지 않는다', async () => {
    const { user, onApplied } = await openWith([EXPAND, SCHEDULE, CLAIM]);
    for (const button of screen.getAllByTestId('memo-read-fact-show')) {
      await user.click(button);
      await waitFor(() => expect(button).not.toBeInTheDocument());
    }
    expect(mockedFacts).toHaveBeenCalledTimes(2);
    expect(mockedOutcome).not.toHaveBeenCalled();
    expect(mockedIndustries).not.toHaveBeenCalled();
    expect(mockedNote).not.toHaveBeenCalled();
    expect(onApplied).not.toHaveBeenCalled();
    // 일정 제안은 여전히 [반영]을 기다린다.
    expect(screen.getByTestId('memo-read-apply-NEXT_SCHEDULE')).toBeEnabled();
  });

  it('Given 알아낸 것과 다음 일정 제안이 함께 옴 When 일정 [반영] Then 일정만 영업 기록 저장으로 가고 알아낸 것 창구는 불리지 않는다', async () => {
    const { user, onApplied } = await openWith([EXPAND, SCHEDULE]);
    await user.click(screen.getByTestId('memo-read-apply-NEXT_SCHEDULE'));
    await waitFor(() => expect(mockedOutcome).toHaveBeenCalledTimes(1));
    expect(mockedOutcome).toHaveBeenCalledWith(
      'opp-1',
      { status: 'IN_PROGRESS', nextScheduleAt: '2026-12-02', nextScheduleNote: '자료 보내기' },
      'park-lee',
    );
    expect(onApplied).toHaveBeenCalledWith(
      'NEXT_SCHEDULE',
      expect.objectContaining({ version: 3 }),
    );
    expect(mockedFacts).not.toHaveBeenCalled();
    // 알아낸 것 줄은 그대로 [올리기]를 기다린다.
    expect(screen.getByTestId('memo-read-fact-show')).toBeEnabled();
  });
});
