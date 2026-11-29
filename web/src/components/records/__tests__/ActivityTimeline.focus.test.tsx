// 기록으로 가기(#997): 기업 정보의 "기록 보기 →" · "기록 ↓" · "메모 보기 →"가 가리킨 줄을 활동 이력에서 찾아
// 스크롤 · 초점 · 잠깐 강조한다. 그 줄이 "더 보기" 뒤에 접혀 있거나 거르기에 걸려 있으면 펴고 "전체"로 돌린 뒤 간다.
// 서버 호출(getActivity)은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 실제 스크롤 위치는 이 시험 환경(jsdom)에
// 없어서 "그 줄에 scrollIntoView를 불렀고 초점이 그 줄에 있다"로 확인한다.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ActivityTimeline, { TIMELINE_FLASH_MS, TIMELINE_SHOWN } from '../ActivityTimeline';
import type { TimelineFocus } from '../ActivityTimeline';
import { getActivity, getSalesQuestions } from '../../../api/client';
import type { ActivityItem, ConfigUi } from '../../../api/types';
import { recordLineId } from '../../detail/factRows';
import { FrameContext } from '../../frame/FrameContext';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  getActivity: vi.fn(),
  getSalesQuestions: vi.fn(),
}));

const mockedGet = vi.mocked(getActivity);
const config = { staff: [{ key: 'park-lee', displayName: '영업 담당' }] } as unknown as ConfigUi;
const meta = { updatedAt: '2026-11-29T03:00:00Z' };

/** 날마다 접촉 하나(최근 순). day는 11월의 날짜. */
function contact(day: number): ActivityItem {
  const date = `2026-11-${String(day).padStart(2, '0')}`;
  return {
    at: `${date}T05:00:00Z`,
    actor: 'park-lee',
    kind: 'CONTACT_ATTEMPT',
    summary: `접촉 · ${date} 전화 연결됨`,
    recordId: `outcome-${day}`,
    recordKind: 'OUTCOME',
    cancelled: false,
    status: 'IN_PROGRESS',
    method: 'CALL',
    result: 'REACHED',
    attemptedAt: date,
    memo: `${day}일 통화 메모`,
  };
}

function note(day: number): ActivityItem {
  const date = `2026-11-${String(day).padStart(2, '0')}`;
  return {
    at: `${date}T06:00:00Z`,
    actor: 'park-lee',
    kind: 'NOTE',
    summary: `${day}일 메모 글`,
    recordId: `note-${day}`,
    recordKind: 'NOTE',
    cancelled: false,
    noteKind: 'MEMO',
    text: `${day}일 메모 글`,
  };
}

/** 최근 6일의 접촉(28일 … 23일) + 가장 오래된 날(20일)의 메모. 처음에는 최근 5묶음만 보인다. */
const ITEMS: ActivityItem[] = [28, 27, 26, 25, 24, 23].map(contact).concat([note(20)]);

const scrollIntoView = vi.fn();

function view(focus: TimelineFocus | null) {
  return (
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
      <ActivityTimeline oppId="opp-1" focus={focus} />
    </FrameContext.Provider>
  );
}

async function renderTimeline(focus: TimelineFocus | null = null) {
  const utils = render(view(focus));
  await waitFor(() => expect(screen.getAllByTestId('timeline-block').length).toBeGreaterThan(0));
  return { go: (next: TimelineFocus) => utils.rerender(view(next)) };
}

function lineOf(kind: 'NOTE' | 'OUTCOME', id: string): HTMLElement | null {
  return document.getElementById(recordLineId({ recordKind: kind, recordId: id }));
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = scrollIntoView;
  mockedGet.mockResolvedValue({ data: ITEMS, meta });
  vi.mocked(getSalesQuestions).mockRejectedValue(
    new Error('이 시험에서는 질문 파일을 쓰지 않는다'),
  );
});

describe('활동 이력 › 기록으로 가기 (#997)', () => {
  it('Given 가리킨 줄이 없음 When 그리면 Then 아무 데도 가지 않고 처음 모습(최근 5묶음, 전체) 그대로다', async () => {
    await renderTimeline();
    expect(screen.getAllByTestId('timeline-block')).toHaveLength(TIMELINE_SHOWN);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(screen.queryByTestId('timeline-focus-missing')).not.toBeInTheDocument();
    expect(document.querySelector('[data-flash="true"]')).toBeNull();
  });

  it('Given 보이는 줄 When 그 접촉으로 가면 Then 그 줄로 스크롤 · 초점이 가고 잠깐 강조됐다가 풀리며, 접힌 줄을 펴지 않는다', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { go } = await renderTimeline();
      go({ recordKind: 'OUTCOME', recordId: 'outcome-27', seq: 1 });
      const line = await waitFor(() => {
        const found = lineOf('OUTCOME', 'outcome-27');
        expect(found).toHaveAttribute('data-flash', 'true');
        return found as HTMLElement;
      });
      expect(line).toHaveAttribute('data-testid', 'timeline-item');
      expect(within(line).getByTestId('timeline-card-memo')).toHaveTextContent('27일 통화 메모');
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.instances[0]).toBe(line);
      expect(line).toHaveFocus();
      // 필요 없으면 펼치지 않는다.
      expect(screen.getAllByTestId('timeline-block')).toHaveLength(TIMELINE_SHOWN);
      act(() => {
        vi.advanceTimersByTime(TIMELINE_FLASH_MS + 10);
      });
      expect(line).not.toHaveAttribute('data-flash');
    } finally {
      vi.useRealTimers();
    }
  });

  it('Given "더 보기" 뒤에 접힌 메모 When 그 메모로 가면 Then 펼친 뒤 그 줄로 가고 "접기" 단추가 보인다', async () => {
    const { go } = await renderTimeline();
    // 처음에는 접혀 있어 그 줄이 화면에 없다.
    expect(lineOf('NOTE', 'note-20')).toBeNull();
    expect(screen.getByTestId('timeline-more')).toHaveTextContent('더 보기 2건');
    go({ recordKind: 'NOTE', recordId: 'note-20', seq: 1 });
    const line = await waitFor(() => {
      const found = lineOf('NOTE', 'note-20');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(line).toHaveTextContent('20일 메모 글');
    expect(line).toHaveAttribute('data-flash', 'true');
    expect(scrollIntoView.mock.instances[0]).toBe(line);
    expect(line).toHaveFocus();
    expect(screen.getByTestId('timeline-more')).toHaveTextContent('접기');
  });

  it('Given 거르기를 "메모"로 둠 When 접촉 기록으로 가면 Then 거르기가 "전체"로 돌아가고 그 접촉 카드로 간다', async () => {
    const { go } = await renderTimeline();
    fireEvent.click(screen.getByTestId('timeline-group-MEMO'));
    expect(screen.getByTestId('timeline-group-MEMO')).toHaveAttribute('aria-pressed', 'true');
    expect(lineOf('OUTCOME', 'outcome-28')).toBeNull();
    go({ recordKind: 'OUTCOME', recordId: 'outcome-28', seq: 1 });
    const line = await waitFor(() => {
      const found = lineOf('OUTCOME', 'outcome-28');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    expect(screen.getByTestId('timeline-group-ALL')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('timeline-group-MEMO')).toHaveAttribute('aria-pressed', 'false');
    expect(within(line).getByTestId('timeline-card')).toBeInTheDocument();
    expect(line).toHaveFocus();
  });

  it('Given 거르기가 그 줄을 이미 보이는 "접촉" When 접촉 기록으로 가면 Then 거르기를 바꾸지 않는다', async () => {
    const { go } = await renderTimeline();
    fireEvent.click(screen.getByTestId('timeline-group-CONTACT'));
    go({ recordKind: 'OUTCOME', recordId: 'outcome-26', seq: 1 });
    await waitFor(() => expect(lineOf('OUTCOME', 'outcome-26')).toHaveFocus());
    expect(screen.getByTestId('timeline-group-CONTACT')).toHaveAttribute('aria-pressed', 'true');
  });

  it('Given 같은 줄을 다시 누름 When seq가 달라지면 Then 다시 그 줄로 간다', async () => {
    const { go } = await renderTimeline();
    go({ recordKind: 'OUTCOME', recordId: 'outcome-27', seq: 1 });
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    go({ recordKind: 'OUTCOME', recordId: 'outcome-27', seq: 2 });
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));
  });

  it('Given 활동 이력에 없는 기록 When 그 기록으로 가면 Then 조용히 넘기지 않고 "그 기록을 찾지 못했습니다"를 알리며, [닫기]로 지운다', async () => {
    const { go } = await renderTimeline();
    go({ recordKind: 'OUTCOME', recordId: 'outcome-gone', seq: 1 });
    const alert = await screen.findByTestId('timeline-focus-missing');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent('그 기록을 찾지 못했습니다.');
    // 안내 자리로 화면과 초점을 옮긴다(누른 곳에서 보이게).
    expect(scrollIntoView.mock.instances[0]).toBe(alert);
    expect(alert).toHaveFocus();
    expect(document.querySelector('[data-flash="true"]')).toBeNull();
    fireEvent.click(within(alert).getByTestId('timeline-focus-missing-close'));
    expect(screen.queryByTestId('timeline-focus-missing')).not.toBeInTheDocument();
  });

  it('Given 활동 이력을 아직 받는 중 When 가리킨 줄이 먼저 오면 Then 받은 뒤 펼쳐서 그 줄로 간다', async () => {
    let finish: (value: Awaited<ReturnType<typeof getActivity>>) => void = () => {};
    mockedGet.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    render(view({ recordKind: 'NOTE', recordId: 'note-20', seq: 1 }));
    expect(screen.getByTestId('timeline-loading')).toBeInTheDocument();
    expect(scrollIntoView).not.toHaveBeenCalled();
    // 받는 중에는 "찾지 못했습니다"를 보이지 않는다.
    expect(screen.queryByTestId('timeline-focus-missing')).not.toBeInTheDocument();
    await act(async () => {
      finish({ data: ITEMS, meta });
    });
    await waitFor(() => expect(lineOf('NOTE', 'note-20')).toHaveFocus());
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
