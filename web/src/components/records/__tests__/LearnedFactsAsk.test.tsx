// 접촉을 저장한 뒤 "이번에 알아낸 것 — 기업 정보에 올릴까요?"(#997 시안 "가").
// 저장 응답에는 방금 저장한 접촉의 기록 번호가 없어서, 저장 전 목록과 저장 뒤 다시 읽은 목록을 견줘
// "저장 전에는 없던 접촉에서 왔고 아직 정하지 않은 줄"을 이번에 알아낸 것으로 본다.
// 서버 호출은 가짜로 바꾼 확인이며 실제 서버 · 실제 AI 연결 확인이 아니다. 회사 · 사람 · 글은 지어낸 것이다.
import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RecordsArea from '../RecordsArea';
import LearnedFactsAsk from '../LearnedFactsAsk';
import { ApiError, getSalesQuestions, postNote, postOutcome } from '../../../api/client';
import { postCoach } from '../../../api/coach';
import { postLearnedFacts } from '../../../api/learnedFacts';
import type { LearnedFactView } from '../../../api/types';
import { FrameContext } from '../../frame/FrameContext';
import type { FrameValue } from '../../frame/FrameContext';
import { chipOf } from '../../../test/chipOf';
import { learnedFact } from '../../../test/learnedFacts';
import {
  QUICK_OUTCOME,
  QUICK_QUESTIONS,
  QUICK_RESULT,
  QUICK_STEP,
  quickFrame,
} from '../../../test/quickRecordSample';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  postOutcome: vi.fn(),
  postNote: vi.fn(),
  getSalesQuestions: vi.fn(),
}));
vi.mock('../../../api/coach', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/coach')>()),
  postCoach: vi.fn(),
}));
vi.mock('../../../api/learnedFacts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/learnedFacts')>()),
  postLearnedFacts: vi.fn(),
}));

const mockedLearned = vi.mocked(postLearnedFacts);
const mockedOutcome = vi.mocked(postOutcome);
const meta = { updatedAt: '2026-11-29T03:00:00Z' };

/** 직접 고르는 양식(영업 코치 꺼짐). */
const formFrame: FrameValue = {
  config: null,
  staffKey: 'park-lee',
  setStaffKey: () => {},
  canRecord: true,
  setBannerMeta: () => {},
  setPageTitle: () => {},
};

/** 예전 접촉(11/7)에서 들었고 아직 정하지 않은 답. 이번 접촉의 것이 아니다. */
const OLD_PENDING = learnedFact({
  questionId: 'QUOTE_REQUEST',
  question: '자료나 견적을 요청했나요?',
  keyword: '자료·견적 요청',
  answerId: 'QUOTE',
  answer: '견적 요청',
  heardAnswerId: 'QUOTE',
  heardAnswer: '견적 요청',
  recordId: 'outcome-old',
});
/** 이번 접촉(방금 저장)에서 들은 답 둘. */
const NEW_PLATING = learnedFact({ day: '2026-11-29', recordId: 'outcome-new' });
const NEW_SWITCH = learnedFact({
  questionId: 'SWITCH_INTENT',
  question: '외주처를 바꿀 생각이 있나요?',
  keyword: '외주처 바꿀 생각',
  answerId: 'YES',
  answer: '있음',
  heardAnswerId: 'YES',
  heardAnswer: '있음',
  day: '2026-11-29',
  recordId: 'outcome-new',
});

/**
 * 상세 화면이 하는 일을 흉내 낸다: 접촉을 저장하면(onSalesStepChanged) 상세를 다시 읽어 새 목록을 넘기고,
 * 올리기 · 안 올림을 저장하면 응답의 목록으로 바꾼다.
 */
function Harness({
  frame,
  before,
  after,
  onReloaded,
}: {
  frame: FrameValue;
  before: LearnedFactView[];
  after: LearnedFactView[];
  onReloaded?: () => void;
}) {
  const [facts, setFacts] = useState(before);
  return (
    <FrameContext.Provider value={frame}>
      <RecordsArea
        oppId="opp-1"
        salesStep={QUICK_STEP}
        outcome={QUICK_OUTCOME}
        learnedFacts={facts}
        onLearnedFactsSaved={setFacts}
        onSalesStepChanged={() => {
          setFacts(after);
          onReloaded?.();
        }}
      />
    </FrameContext.Provider>
  );
}

type User = ReturnType<typeof userEvent.setup>;

/** 직접 고르는 양식에서 [접촉 기록 저장]. */
async function saveByForm(user: User) {
  await user.click(chipOf('records-kind', '대면'));
  await user.click(chipOf('records-contact-result', '연결됨'));
  await user.click(screen.getByTestId('records-contact-save-button'));
  await waitFor(() => expect(mockedOutcome).toHaveBeenCalled());
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedOutcome.mockResolvedValue({
    data: {
      version: 2,
      updatedBy: 'park-lee',
      updatedAt: '2026-11-29T03:15:00Z',
      status: 'IN_PROGRESS',
    },
    meta: {},
  });
  vi.mocked(postNote).mockResolvedValue({
    data: {
      noteId: 'note-9',
      version: 3,
      updatedBy: 'park-lee',
      updatedAt: '2026-11-29T03:16:00Z',
    },
    meta: {},
  });
  vi.mocked(getSalesQuestions).mockResolvedValue({ data: QUICK_QUESTIONS, meta: {} });
  mockedLearned.mockResolvedValue({ data: { learnedFacts: [] }, meta });
});

describe('가. 접촉 저장 뒤 상자가 뜨는 조건 (#997)', () => {
  it('Given 예전에 들었고 아직 정하지 않은 답이 있음 When 접촉을 저장하기 전 Then 상자가 없다(기업 상세의 주황 줄 몫이다)', async () => {
    render(<Harness frame={formFrame} before={[OLD_PENDING]} after={[OLD_PENDING]} />);
    await screen.findByTestId('records-area');
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
  });

  it('Given [접촉 기록 저장]으로 저장 When 상세를 다시 읽어 이번 접촉의 답 둘이 오면 Then "이번에 알아낸 것 2가지 · 기업 정보에 올릴까요?"와 줄마다 [올리기][안 올림], 아래 [모두 올리기][나중에] · 안내가 보이고 예전 답은 들어가지 않는다', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        frame={formFrame}
        before={[OLD_PENDING]}
        after={[NEW_PLATING, NEW_SWITCH, OLD_PENDING]}
      />,
    );
    await saveByForm(user);
    const box = await screen.findByTestId('learned-ask');
    expect(box).toHaveAttribute('data-count', '2');
    expect(within(box).getByTestId('learned-ask-title')).toHaveTextContent(
      /^이번에 알아낸 것 2가지$/,
    );
    expect(box).toHaveTextContent('기업 정보(한눈에 · 왜 이 회사인가)에 올릴까요?');
    const rows = within(box).getAllByTestId('learned-ask-row');
    expect(rows.map((row) => row.getAttribute('data-question'))).toEqual([
      'PLATING_NOW',
      'SWITCH_INTENT',
    ]);
    expect(rows[0]).toHaveTextContent('지금 도금 방식 외주 줌');
    expect(
      within(rows[0]).getByRole('button', { name: '지금 도금 방식 외주 줌 올리기' }),
    ).toBeEnabled();
    expect(
      within(rows[0]).getByRole('button', { name: '지금 도금 방식 외주 줌 안 올림' }),
    ).toBeEnabled();
    expect(within(box).getByTestId('learned-ask-show-all')).toHaveTextContent('모두 올리기');
    expect(within(box).getByTestId('learned-ask-later')).toHaveTextContent('나중에');
    expect(within(box).getByTestId('learned-ask-hint')).toHaveTextContent(
      '올린 것만 기업 정보에 근거로 보입니다. 들은 말이 확실하지 않으면 [안 올림]을 누르세요. 나중에 기업 상세에서 바꿀 수 있습니다.',
    );
    // 저장만으로는 아무것도 올리지 않는다.
    expect(mockedLearned).not.toHaveBeenCalled();
  });

  it('Given 영업 코치 확인 화면의 [이대로 저장]으로 저장 When 상세를 다시 읽어 이번 접촉의 답이 오면 Then 같은 상자가 보인다', async () => {
    const user = userEvent.setup();
    vi.mocked(postCoach).mockResolvedValue({ data: QUICK_RESULT, meta: {} });
    render(<Harness frame={quickFrame()} before={[]} after={[NEW_PLATING]} />);
    const input = await screen.findByTestId('records-contact-memo');
    fireEvent.change(input, { target: { value: '구매팀과 통화. 도금은 외주 준다고 함' } });
    // 꼬리 질문 묶음을 받아야 [보내기]가 눌린다(묶음은 이 파일의 앞 시험에서 이미 받아 두었을 수 있다).
    await waitFor(() => expect(screen.getByTestId('coach-send')).toBeEnabled());
    await user.click(screen.getByTestId('coach-send'));
    const review = await screen.findByTestId('coach-review');
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
    await user.click(within(review).getByTestId('coach-save'));
    const box = await screen.findByTestId('learned-ask');
    expect(within(box).getByTestId('learned-ask-title')).toHaveTextContent(
      /^이번에 알아낸 것 1가지$/,
    );
    expect(mockedOutcome).toHaveBeenCalledTimes(1);
  });

  it('Given 접촉을 저장 When 다시 읽은 목록에 이번 접촉에서 온 결정 전 줄이 없으면(같은 답을 다시 들어 앞선 결정이 그대로 · 예전 답만 남음) Then 상자가 뜨지 않는다', async () => {
    const user = userEvent.setup();
    const onReloaded = vi.fn();
    render(
      <Harness
        frame={formFrame}
        before={[OLD_PENDING, learnedFact({ decision: 'SHOWN', recordId: 'outcome-old' })]}
        // 같은 답을 이번에도 들었다: 줄은 새 접촉을 가리키지만 앞선 결정(올림)이 그대로다.
        after={[OLD_PENDING, learnedFact({ decision: 'SHOWN', recordId: 'outcome-new' })]}
        onReloaded={onReloaded}
      />,
    );
    await saveByForm(user);
    await waitFor(() => expect(onReloaded).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
  });

  it('Given 접촉 저장이 실패 When 누르면 Then 상자가 뜨지 않는다', async () => {
    const user = userEvent.setup();
    mockedOutcome.mockRejectedValue(new Error('network'));
    render(<Harness frame={formFrame} before={[]} after={[NEW_PLATING]} />);
    await saveByForm(user);
    expect(await screen.findByTestId('records-contact-error')).toBeInTheDocument();
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
  });
});

describe('가. 상자에서 올리기 · 안 올림 · 모두 올리기 · 나중에 (#997)', () => {
  async function openBox(user: User) {
    render(<Harness frame={formFrame} before={[]} after={[NEW_PLATING, NEW_SWITCH]} />);
    await saveByForm(user);
    return screen.findByTestId('learned-ask');
  }

  it('Given 상자 When 한 줄의 [올리기] Then 그 줄만 들은 답 · SHOWN으로 보내고, 정한 줄은 상자에서 빠진다', async () => {
    const user = userEvent.setup();
    const box = await openBox(user);
    mockedLearned.mockResolvedValue({
      data: { learnedFacts: [{ ...NEW_PLATING, decision: 'SHOWN' }, NEW_SWITCH] },
      meta,
    });
    await user.click(within(box).getAllByTestId('learned-ask-show')[0]);
    await waitFor(() =>
      expect(
        within(screen.getByTestId('learned-ask')).getAllByTestId('learned-ask-row'),
      ).toHaveLength(1),
    );
    expect(mockedLearned).toHaveBeenCalledWith(
      'opp-1',
      [{ questionId: 'PLATING_NOW', answerId: 'OUTSOURCED', decision: 'SHOWN' }],
      'park-lee',
    );
    expect(screen.getByTestId('learned-ask')).toHaveTextContent('이번에 알아낸 것 1가지');
    expect(screen.getByTestId('learned-ask-row')).toHaveAttribute('data-question', 'SWITCH_INTENT');
  });

  it('Given 상자 When 한 줄의 [안 올림] Then 그 줄만 HIDDEN으로 보내고, 다 정하면 상자가 닫힌다', async () => {
    const user = userEvent.setup();
    const box = await openBox(user);
    mockedLearned.mockResolvedValue({
      data: {
        learnedFacts: [
          { ...NEW_PLATING, decision: 'SHOWN' },
          { ...NEW_SWITCH, decision: 'HIDDEN' },
        ],
      },
      meta,
    });
    await user.click(within(box).getAllByTestId('learned-ask-hide')[1]);
    await waitFor(() => expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument());
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      { questionId: 'SWITCH_INTENT', answerId: 'YES', decision: 'HIDDEN' },
    ]);
  });

  it('Given 상자 When [모두 올리기] Then 남은 줄 전부를 한 요청으로 보내고 상자가 닫힌다', async () => {
    const user = userEvent.setup();
    const box = await openBox(user);
    mockedLearned.mockResolvedValue({
      data: {
        learnedFacts: [
          { ...NEW_PLATING, decision: 'SHOWN' },
          { ...NEW_SWITCH, decision: 'SHOWN' },
        ],
      },
      meta,
    });
    await user.click(within(box).getByTestId('learned-ask-show-all'));
    await waitFor(() => expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument());
    expect(mockedLearned).toHaveBeenCalledTimes(1);
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      { questionId: 'PLATING_NOW', answerId: 'OUTSOURCED', decision: 'SHOWN' },
      { questionId: 'SWITCH_INTENT', answerId: 'YES', decision: 'SHOWN' },
    ]);
  });

  it('Given 상자 When [나중에] Then 저장 없이(요청 0건) 닫힌다', async () => {
    const user = userEvent.setup();
    const box = await openBox(user);
    await user.click(within(box).getByTestId('learned-ask-later'));
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
    expect(mockedLearned).not.toHaveBeenCalled();
  });

  it('Given 그 사이 답이 바뀜(409) When [올리기] Then "그 사이 답이 바뀌었습니다"와 [다시 읽기]가 그 자리에 보이고, 줄은 그대로 남으며 다시 읽기를 누르면 상세를 다시 읽는다', async () => {
    const user = userEvent.setup();
    const onReloaded = vi.fn();
    render(
      <Harness
        frame={formFrame}
        before={[]}
        after={[NEW_PLATING, NEW_SWITCH]}
        onReloaded={onReloaded}
      />,
    );
    await saveByForm(user);
    const box = await screen.findByTestId('learned-ask');
    expect(onReloaded).toHaveBeenCalledTimes(1);
    mockedLearned.mockRejectedValue(
      new ApiError(409, {
        message: '그 사이 이 회사의 답이 바뀌었습니다.',
        nextAction: '화면을 새로 고쳐 지금 알아낸 것을 확인해 주세요.',
        ref: 'r-1',
        kind: 'STALE_VALUE',
      }),
    );
    await user.click(within(box).getAllByTestId('learned-ask-show')[0]);
    const error = await within(box).findByTestId('learned-ask-error');
    expect(error).toHaveTextContent('그 사이 답이 바뀌었습니다.');
    expect(within(box).getAllByTestId('learned-ask-row')).toHaveLength(2);
    await user.click(within(error).getByTestId('fact-reload'));
    expect(onReloaded).toHaveBeenCalledTimes(2);
  });
});

describe('가. 상자 부품 · 권한 (#997)', () => {
  it('Given 줄이 없음 When 그리면 Then 아무것도 그리지 않는다', () => {
    render(
      <FrameContext.Provider value={formFrame}>
        <LearnedFactsAsk oppId="opp-1" facts={[]} onSaved={() => {}} onLater={() => {}} />
      </FrameContext.Provider>,
    );
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
  });

  it.each([
    ['보기 전용', { staffKey: 'viewer', canRecord: false }],
    ['담당자 미선택', { staffKey: null, canRecord: false }],
  ])(
    'Given %s When 상자를 보면 Then [올리기] · [안 올림] · [모두 올리기]를 누를 수 없고 "먼저 담당자를 고르세요"가 보인다',
    (_name, staff) => {
      render(
        <FrameContext.Provider value={{ ...formFrame, ...staff }}>
          <LearnedFactsAsk
            oppId="opp-1"
            facts={[NEW_PLATING]}
            onSaved={() => {}}
            onLater={() => {}}
          />
        </FrameContext.Provider>,
      );
      expect(screen.getByTestId('learned-ask-show')).toBeDisabled();
      expect(screen.getByTestId('learned-ask-hide')).toBeDisabled();
      expect(screen.getByTestId('learned-ask-show-all')).toBeDisabled();
      expect(screen.getByTestId('learned-ask-pick-staff')).toHaveTextContent(
        '먼저 담당자를 고르세요',
      );
      expect(mockedLearned).not.toHaveBeenCalled();
    },
  );
});
