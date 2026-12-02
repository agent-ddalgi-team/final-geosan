// 기업 상세에서 "알아낸 것"이 이어지는지(#997): 상세 응답의 learnedFacts · memoFacts가 한눈에(주황 알림 · "통화로 알아낸 것" 갈래)와
// 왜 이 회사인가("담당자가 확인한 것" 묶음)에 보이고, 올리기 · 고치기 · 내리기를 저장하면 응답의 목록으로 세 곳이 함께 바뀌며,
// "기록 보기 →"가 오른쪽 "기록" 칸의 그 줄로 간다.
// 서버 호출은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 실제 스크롤 위치는 이 시험 환경(jsdom)에 없어
// "그 줄에 scrollIntoView를 불렀고 초점이 그 줄에 있다"로 확인한다. 회사 · 사람 · 글은 지어낸 것이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import OpportunityDetailPage from '../OpportunityDetailPage';
import {
  getActivity,
  getOpportunityDetail,
  getPeers,
  getSalesQuestions,
  postOutcome,
} from '../../api/client';
import { postLearnedFacts, postMemoFacts } from '../../api/learnedFacts';
import type {
  ActivityItem,
  Envelope,
  LearnedFactView,
  MemoFactView,
  OpportunityDetail,
} from '../../api/types';
import { recordLineId } from '../../components/detail/factRows';
import { FrameContext } from '../../components/frame/FrameContext';
import { chipOf } from '../../test/chipOf';
import detailFixture from '../../test/fixtures/opportunity-detail-apjeong.json';
import { FACT_QUESTIONS, learnedFact, memoFact } from '../../test/learnedFacts';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  getOpportunityDetail: vi.fn(),
  getActivity: vi.fn(),
  getPeers: vi.fn(),
  getSalesQuestions: vi.fn(),
  postOutcome: vi.fn(),
}));
vi.mock('../../api/learnedFacts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/learnedFacts')>()),
  postLearnedFacts: vi.fn(),
  postMemoFacts: vi.fn(),
}));

const mockedGet = vi.mocked(getOpportunityDetail);
const mockedLearned = vi.mocked(postLearnedFacts);
const mockedMemo = vi.mocked(postMemoFacts);
const fixtureData = detailFixture.data as unknown as OpportunityDetail;
const meta = { updatedAt: '2026-11-29T03:00:00Z' };

const SHOWN = learnedFact({
  decision: 'SHOWN',
  decidedAt: '2026-11-07T06:00:00Z',
  decidedBy: 'park-lee',
});
const PENDING = learnedFact({
  questionId: 'SWITCH_INTENT',
  question: '외주처를 바꿀 생각이 있나요?',
  keyword: '외주처 바꿀 생각',
  answerId: 'YES',
  answer: '있음',
  heardAnswerId: 'YES',
  heardAnswer: '있음',
  day: '2026-11-25',
  method: 'EMAIL',
  recordId: 'outcome-1125',
});
const MEMO = memoFact();

function detailWith(
  learnedFacts?: LearnedFactView[],
  memoFacts?: MemoFactView[],
): OpportunityDetail {
  return {
    ...fixtureData,
    records: {
      ...fixtureData.records,
      ...(learnedFacts ? { learnedFacts } : {}),
      ...(memoFacts ? { memoFacts } : {}),
    },
  };
}

function reply(data: OpportunityDetail): Envelope<OpportunityDetail> {
  return { data, meta };
}

/** 활동 이력: 최근 6일의 메모 + 11/7 통화(가장 오래돼 처음에는 "더 보기" 뒤에 접혀 있다). */
const ACTIVITY: ActivityItem[] = [
  ...[28, 27, 26, 25, 24, 23].map((day): ActivityItem => ({
    at: `2026-11-${day}T05:00:00Z`,
    actor: 'park-lee',
    kind: 'NOTE',
    summary: `${day}일 메모`,
    recordId: `note-${day}`,
    recordKind: 'NOTE',
    cancelled: false,
    noteKind: 'MEMO',
    text: `${day}일 메모`,
  })),
  {
    at: '2026-11-07T05:00:00Z',
    actor: 'park-lee',
    kind: 'CONTACT_ATTEMPT',
    summary: '접촉 · 2026-11-07 전화 연결됨',
    recordId: 'outcome-1107',
    recordKind: 'OUTCOME',
    cancelled: false,
    status: 'IN_PROGRESS',
    method: 'CALL',
    result: 'REACHED',
    attemptedAt: '2026-11-07',
    memo: '도금은 외주 준다고 함',
  },
];

function renderPage(
  staff: { staffKey: string | null; canRecord: boolean } = {
    staffKey: 'park-lee',
    canRecord: true,
  },
) {
  render(
    <MemoryRouter initialEntries={['/opportunities/opp-1']}>
      <FrameContext.Provider
        value={{
          config: null,
          ...staff,
          setStaffKey: () => {},
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <Routes>
          <Route path="/opportunities/:oppId" element={<OpportunityDetailPage />} />
        </Routes>
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

const scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = scrollIntoView;
  vi.mocked(getActivity).mockResolvedValue({ data: ACTIVITY, meta });
  vi.mocked(getPeers).mockRejectedValue(new Error('비슷한 회사는 이 시험에서 보지 않는다'));
  vi.mocked(getSalesQuestions).mockResolvedValue({ data: FACT_QUESTIONS, meta });
});

describe('기업 상세 › 알아낸 것 (#997)', () => {
  it('Given 서버가 알아낸 것을 주지 않는 응답(옛 서버) When 상세를 열면 Then 주황 알림 · "통화로 알아낸 것" 갈래 · "담당자가 확인한 것" 묶음이 모두 없다', async () => {
    mockedGet.mockResolvedValue(reply(detailWith()));
    renderPage();
    await screen.findByTestId('detail-glance');
    expect(screen.queryByTestId('pending-facts')).not.toBeInTheDocument();
    expect(screen.queryByTestId('glance-key-learned')).not.toBeInTheDocument();
    expect(screen.queryByTestId('staff-facts')).not.toBeInTheDocument();
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
  });

  it('Given 올린 답 하나 · 결정 전 하나 · 올린 메모 글 하나 When 상세를 열면 Then 한눈에 위 주황 알림, "통화로 알아낸 것" 두 줄, 공식 근거 아래 "담당자가 확인한 것" 두 줄이 보인다', async () => {
    mockedGet.mockResolvedValue(reply(detailWith([SHOWN, PENDING], [MEMO])));
    renderPage();
    const block = await screen.findByTestId('detail-glance-why');
    // 주황 알림은 한 블록 맨 위(한눈에 위)에 있다.
    const alert = within(block).getByTestId('pending-facts');
    const glance = within(block).getByTestId('detail-glance');
    expect(alert.compareDocumentPosition(glance) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(alert).getByTestId('pending-facts-text')).toHaveTextContent(
      '아직 정하지 않은 것 1가지가 있습니다 · 외주처 바꿀 생각: 있음 (11/25 메일)',
    );
    const learned = within(glance).getByTestId('glance-key-learned');
    expect(
      within(learned)
        .getAllByTestId('glance-key-text')
        .map((node) => node.textContent),
    ).toEqual(['지금 도금 방식 외주 줌', '12월에 2호기 증설 예정']);
    const reasons = within(block).getByTestId('detail-reasons');
    const group = within(reasons).getByTestId('staff-facts');
    expect(
      within(group)
        .getAllByTestId('staff-fact')
        .map((row) => row.getAttribute('data-kind')),
    ).toEqual(['LEARNED', 'MEMO']);
    expect(within(group).getByTestId('staff-facts-pending')).toBeInTheDocument();
    // 묶음은 "왜 이 회사인가"의 공식 자료(근거 문장 · 근거 자료) 아래 맨 끝에 온다.
    // (공식 근거 줄이 그대로인지는 `StaffFacts.test.tsx`가 본다.)
    expect(reasons.lastElementChild).toBe(group);
    expect(reasons.children.length).toBeGreaterThan(2);
  });

  it('Given 결정 전인 답 When 주황 알림의 [올리기] Then 들은 답 · SHOWN을 보내고, 응답의 목록으로 알림이 사라지며 한눈에와 묶음에 그 줄이 함께 생긴다(상세를 다시 불러오지 않는다)', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply(detailWith([SHOWN, PENDING], [])));
    mockedLearned.mockResolvedValue({
      data: { learnedFacts: [SHOWN, { ...PENDING, decision: 'SHOWN', decidedBy: 'park-lee' }] },
      meta,
    });
    renderPage();
    const alert = await screen.findByTestId('pending-facts');
    expect(screen.getAllByTestId('staff-fact')).toHaveLength(1);
    await user.click(within(alert).getByTestId('pending-fact-show'));
    await waitFor(() => expect(screen.queryByTestId('pending-facts')).not.toBeInTheDocument());
    expect(mockedLearned).toHaveBeenCalledWith(
      'opp-1',
      [{ questionId: 'SWITCH_INTENT', answerId: 'YES', decision: 'SHOWN' }],
      'park-lee',
    );
    expect(
      within(screen.getByTestId('glance-key-learned'))
        .getAllByTestId('glance-key-text')
        .map((node) => node.textContent),
    ).toEqual(['지금 도금 방식 외주 줌', '외주처 바꿀 생각 있음']);
    expect(screen.getAllByTestId('staff-fact')).toHaveLength(2);
    expect(screen.queryByTestId('staff-facts-pending')).not.toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(1);
  });

  it('Given 올린 답 When 묶음에서 [고치기] → 다른 보기 → [고쳐서 올리기] Then 꼬리 질문 묶음의 보기로 고치고, 한눈에 줄도 고친 값으로 바뀐다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply(detailWith([SHOWN], [])));
    mockedLearned.mockResolvedValue({
      data: {
        learnedFacts: [
          {
            ...SHOWN,
            answerId: 'IN_HOUSE',
            answer: '직접 함',
            corrected: true,
            decidedAt: '2026-11-29T02:00:00Z',
          },
        ],
      },
      meta,
    });
    renderPage();
    const group = await screen.findByTestId('staff-facts');
    await waitFor(() => expect(within(group).getByTestId('staff-fact-fix')).toBeEnabled());
    await user.click(within(group).getByTestId('staff-fact-fix'));
    await user.click(chipOf('staff-fact-fix-options', '직접 함'));
    await user.click(screen.getByTestId('staff-fact-fix-save'));
    await waitFor(() =>
      expect(screen.getByTestId('staff-fact-value')).toHaveTextContent(/^직접 함$/),
    );
    expect(mockedLearned.mock.calls[0][1]).toEqual([
      {
        questionId: 'PLATING_NOW',
        answerId: 'OUTSOURCED',
        decision: 'SHOWN',
        correctedAnswerId: 'IN_HOUSE',
      },
    ]);
    expect(screen.getByTestId('staff-fact-tag')).toHaveTextContent('담당자 수정');
    expect(screen.getByTestId('staff-fact-heard')).toHaveTextContent(
      '통화에서는 "외주 줌" (11/7 통화)',
    );
    expect(
      within(screen.getByTestId('glance-key-learned')).getByTestId('glance-key-line'),
    ).toHaveTextContent('지금 도금 방식 직접 함 담당자 수정 · 11/7 통화');
  });

  it('Given 올린 메모 글 When 묶음에서 [내리기] Then 한눈에 줄과 묶음 줄이 함께 사라지고 그 자리에 "내렸습니다 [되돌리기]"가 남는다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply(detailWith([], [MEMO])));
    mockedMemo.mockResolvedValue({ data: { memoFacts: [] }, meta });
    renderPage();
    const group = await screen.findByTestId('staff-facts');
    expect(screen.getByTestId('glance-key-learned')).toBeInTheDocument();
    await user.click(within(group).getByTestId('staff-fact-lower'));
    await waitFor(() => expect(screen.queryByTestId('glance-key-learned')).not.toBeInTheDocument());
    expect(mockedMemo.mock.calls[0][1]).toEqual([
      {
        factKey: 'mfact-1',
        text: '12월에 2호기 증설 예정',
        sourceRecordKind: 'NOTE',
        sourceRecordId: 'note-1112',
        decision: 'HIDDEN',
      },
    ]);
    expect(screen.queryByTestId('staff-fact')).not.toBeInTheDocument();
    expect(screen.getByTestId('staff-fact-lowered')).toHaveTextContent(
      '내렸습니다 · 12월에 2호기 증설 예정',
    );
  });

  it('Given 올린 답의 접촉이 활동 이력의 "더 보기" 뒤에 접혀 있음 When 묶음의 [기록 보기 →]나 한눈에의 "기록 ↓"를 누르면 Then 오른쪽 기록 칸이 펼쳐지고 그 통화 줄로 스크롤 · 초점이 간다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply(detailWith([SHOWN], [])));
    renderPage();
    const group = await screen.findByTestId('staff-facts');
    await waitFor(() => expect(screen.getAllByTestId('timeline-block').length).toBeGreaterThan(0));
    const id = recordLineId({ recordKind: 'OUTCOME', recordId: 'outcome-1107' });
    expect(document.getElementById(id)).toBeNull();
    await user.click(within(group).getByTestId('staff-fact-record-link'));
    const line = await waitFor(() => {
      const found = document.getElementById(id);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(
      within(screen.getByTestId('activity-timeline')).getByTestId('timeline-more'),
    ).toHaveTextContent('접기');
    expect(line).toHaveTextContent('도금은 외주 준다고 함');
    expect(line).toHaveAttribute('data-flash', 'true');
    expect(line).toHaveFocus();
    expect(scrollIntoView.mock.instances.at(-1)).toBe(line);
    // 한눈에의 "기록 ↓"도 같은 줄로 다시 간다.
    const before = scrollIntoView.mock.calls.length;
    await user.click(
      within(screen.getByTestId('glance-key-learned')).getByTestId('glance-record-link'),
    );
    await waitFor(() => expect(scrollIntoView.mock.calls.length).toBe(before + 1));
    expect(scrollIntoView.mock.instances.at(-1)).toBe(line);
  });

  it('Given 활동 이력에 없는 기록을 가리키는 메모 글 When [메모 보기 →] Then 조용히 넘기지 않고 기록 칸에 "그 기록을 찾지 못했습니다"를 알린다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply(detailWith([], [MEMO])));
    renderPage();
    const group = await screen.findByTestId('staff-facts');
    await waitFor(() => expect(screen.getAllByTestId('timeline-block').length).toBeGreaterThan(0));
    await user.click(within(group).getByTestId('staff-fact-record-link'));
    expect(
      await within(screen.getByTestId('activity-timeline')).findByTestId('timeline-focus-missing'),
    ).toHaveTextContent('그 기록을 찾지 못했습니다.');
  });

  it('Given 알아낸 것이 없는 회사 When 기록 칸에서 접촉을 저장하면 Then 상세를 조용히 다시 읽어 기록 칸에 "이번에 알아낸 것"을 묻고, [나중에]를 눌러도 한눈에 위 주황 줄에 남는다', async () => {
    const user = userEvent.setup();
    const heard = learnedFact({ day: '2026-11-29', recordId: 'outcome-new' });
    mockedGet
      .mockResolvedValueOnce(reply(detailWith([], [])))
      .mockResolvedValue(reply(detailWith([heard], [])));
    vi.mocked(postOutcome).mockResolvedValue({
      data: {
        version: 2,
        updatedBy: 'park-lee',
        updatedAt: '2026-11-29T03:15:00Z',
        status: 'IN_PROGRESS',
      },
      meta,
    });
    renderPage();
    await screen.findByTestId('records-area');
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
    await user.click(chipOf('records-kind', '대면'));
    await user.click(chipOf('records-contact-result', '연결됨'));
    await user.click(screen.getByTestId('records-contact-save-button'));
    const box = await screen.findByTestId('learned-ask');
    expect(within(box).getByTestId('learned-ask-row')).toHaveTextContent('지금 도금 방식 외주 줌');
    // 같은 줄이 한눈에 위 주황 알림에도 있다(아직 정하지 않았다).
    expect(screen.getByTestId('pending-facts')).toHaveAttribute('data-count', '1');
    await user.click(within(box).getByTestId('learned-ask-later'));
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
    expect(screen.getByTestId('pending-facts')).toBeInTheDocument();
    expect(mockedLearned).not.toHaveBeenCalled();
    // 그 뒤 주황 줄에서 올리면 기록 칸에 다시 묻지 않는다.
    mockedLearned.mockResolvedValue({
      data: { learnedFacts: [{ ...heard, decision: 'SHOWN' }] },
      meta,
    });
    await user.click(screen.getByTestId('pending-fact-show'));
    await waitFor(() => expect(screen.queryByTestId('pending-facts')).not.toBeInTheDocument());
    expect(screen.queryByTestId('learned-ask')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('staff-fact')).toHaveLength(1);
  });

  it.each([
    ['보기 전용', { staffKey: 'viewer', canRecord: false }],
    ['담당자 미선택', { staffKey: null, canRecord: false }],
  ])(
    'Given %s When 상세를 열면 Then 알아낸 것은 읽을 수 있지만 올리기 · 안 올림 · 고치기 · 내리기를 누를 수 없다',
    async (_name, staff) => {
      mockedGet.mockResolvedValue(reply(detailWith([SHOWN, PENDING], [MEMO])));
      renderPage(staff);
      const alert = await screen.findByTestId('pending-facts');
      expect(within(alert).getByTestId('pending-fact-show')).toBeDisabled();
      expect(within(alert).getByTestId('pending-fact-hide')).toBeDisabled();
      expect(within(alert).getByTestId('pending-facts-pick-staff')).toHaveTextContent(
        '먼저 담당자를 선택해 주세요.',
      );
      const group = screen.getByTestId('staff-facts');
      for (const button of within(group).getAllByTestId('staff-fact-fix')) {
        expect(button).toBeDisabled();
      }
      for (const button of within(group).getAllByTestId('staff-fact-lower')) {
        expect(button).toBeDisabled();
      }
      expect(within(group).getByTestId('staff-facts-pick-staff')).toBeInTheDocument();
      // 읽는 것은 된다.
      expect(screen.getByTestId('glance-key-learned')).toBeInTheDocument();
      expect(mockedLearned).not.toHaveBeenCalled();
      expect(mockedMemo).not.toHaveBeenCalled();
    },
  );
});
