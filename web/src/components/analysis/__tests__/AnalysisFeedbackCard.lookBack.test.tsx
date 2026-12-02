// #887(PM 결정 2026-11-22) AI 분석 피드백: 지난 제안 돌아보기 묶음과 다음 할 일 [넣기].
// [넣기]는 영업 코치와 같은 줄을 쓰고, 영업 분석에서 눌렀다는 표시(source ANALYSIS)를 함께 보낸다. 값은 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AnalysisFeedbackCard from '../AnalysisFeedbackCard';
import { getSalesFeedback } from '../../../api/salesAnalysis';
import type { AnalysisFeedback } from '../../../api/salesAnalysis';
import { postSchedule } from '../../../api/assistant';
import { FrameContext } from '../../frame/FrameContext';
import type { ConfigUi } from '../../../api/types';
import fixture from '../../../test/fixtures/config-ui.json';

vi.mock('../../../api/salesAnalysis', async (original) => ({
  ...(await original<typeof import('../../../api/salesAnalysis')>()),
  getSalesFeedback: vi.fn(),
  requestSalesFeedback: vi.fn(),
}));
vi.mock('../../../api/assistant', async (original) => ({
  ...(await original<typeof import('../../../api/assistant')>()),
  postSchedule: vi.fn(),
}));

const config = (fixture as unknown as { data: ConfigUi }).data;
const PERIOD = { from: '2026-11-01', to: '2026-11-30' };

const BASE: AnalysisFeedback = {
  feedbackId: 'feedback-2',
  periodFrom: '2026-11-01',
  periodTo: '2026-11-30',
  generatedAt: '2026-11-22T01:00:00Z',
  generatedBy: 'park-lee',
  model: 'gpt-6.1-sol',
  promptVersion: '[지시문 버전] analysis-v3',
  inputHash: 'def',
  costUsd: 0.07,
  failure: { where: [], why: [], signals: [], vsSuccess: [], next: [] },
  success: { where: [], why: [], signals: [] },
  next: [{ text: '가상정밀에 이번 주 방문한다.', evidence: ['가상정밀 · 11/20 메모'] }],
  heldBack: [],
  comparedToPrevious: null,
  aiGenerated: true,
};

function renderWith(feedback: AnalysisFeedback) {
  vi.mocked(getSalesFeedback).mockResolvedValue({
    data: { feedback, current: true, switchOn: true },
    meta: {} as never,
  });
  render(
    <MemoryRouter>
      <FrameContext.Provider
        value={{
          config,
          staffKey: 'park-lee',
          setStaffKey: () => {},
          canRecord: true,
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <AnalysisFeedbackCard period={PERIOD} />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(getSalesFeedback).mockReset();
  vi.mocked(postSchedule).mockReset();
});

describe('AI 분석 피드백 · 지난 제안 돌아보기 (#887)', () => {
  it('분석 근거를 펼치면 이전 제안 검토와 받은 날이 보인다', async () => {
    renderWith({
      ...BASE,
      lookBack: [
        {
          text: "지난번 '물량 먼저' → 견적 단계 3곳 중 2곳이 물량을 먼저 물었다.",
          evidence: ['가상정밀 · 11/21 메모'],
        },
      ],
      lookBackFrom: '2026-11-15',
    });
    const section = await screen.findByTestId('feedback-look-back');
    expect(section).not.toBeVisible();
    await userEvent.click(screen.getByText('분석 근거 및 판단 보류'));
    expect(section).toBeVisible();
    expect(section).toHaveTextContent('이전 제안 검토');
    expect(section).toHaveTextContent('2026-11-15 분석의 제안을 이후 영업 기록과 비교했습니다.');
    expect(section).toHaveTextContent("지난번 '물량 먼저'");
  });

  it('옛 저장본처럼 돌아보기·제안 칸이 없으면 그 묶음이 보이지 않는다', async () => {
    renderWith(BASE);
    await screen.findByTestId('feedback-next');
    expect(screen.queryByTestId('feedback-look-back')).toBeNull();
    expect(screen.queryByTestId('feedback-suggestions')).toBeNull();
  });

  it('일정 제안의 [넣기]는 영업 분석 표시와 함께 저장한다', async () => {
    vi.mocked(postSchedule).mockResolvedValue({ data: {}, meta: {} } as never);
    renderWith({
      ...BASE,
      suggestions: [
        {
          oppId: 'opp-1',
          name: '가상정밀',
          actionId: 'VISIT',
          actionLabel: '방문',
          date: '2026-11-25',
          currentScheduleAt: null,
          currentScheduleNote: null,
          outcomeVersion: 3,
        },
      ],
    });
    // #1057: 제안 글("가상정밀에 이번 주 방문한다.")에 회사 이름이 있으면 일정 제안은 그 카드 안에 붙는다.
    const cards = within(await screen.findByTestId('feedback-next')).getAllByRole('listitem');
    const schedule = within(cards[0]).getByTestId('feedback-next-schedule');
    expect(cards[0]).toHaveTextContent('가상정밀에 이번 주 방문한다.');
    expect(schedule).toHaveTextContent('가상정밀');
    expect(screen.queryByTestId('feedback-suggestions')).toBeNull();
    expect(screen.getByTestId('feedback-actions')).toHaveTextContent(
      '[일정 등록]을 누르면 해당 기업의 다음 일정으로 저장됩니다.',
    );
    await userEvent.click(screen.getByTestId('assistant-suggestion-put'));
    expect(postSchedule).toHaveBeenCalledWith(
      'opp-1',
      { nextScheduleAt: '2026-11-25', actionId: 'VISIT', expectedVersion: 3, source: 'ANALYSIS' },
      'park-lee',
    );
    expect(await screen.findByTestId('assistant-suggestion-done')).toBeInTheDocument();
  });
  it('Given 제안 글에 이름이 없는 회사의 일정 제안 Then 카드에 붙이지 않고 "후속 일정 제안" 줄에 따로 보인다 (#1057)', async () => {
    const suggestion = {
      actionId: 'VISIT',
      actionLabel: '방문',
      date: '2026-11-25',
      currentScheduleAt: null,
      currentScheduleNote: null,
      outcomeVersion: 1,
    };
    renderWith({
      ...BASE,
      suggestions: [
        { ...suggestion, oppId: 'opp-1', name: '가상정밀' },
        { ...suggestion, oppId: 'opp-2', name: '다른금속(가상)' },
        // 같은 회사가 한 번 더 와도 한 카드에 두 번 붙이지 않는다.
        { ...suggestion, oppId: 'opp-3', name: '가상정밀' },
      ],
    });
    const card = within(await screen.findByTestId('feedback-next')).getAllByRole('listitem')[0];
    expect(within(card).getAllByTestId('assistant-suggestion')).toHaveLength(1);
    const rest = screen.getByTestId('feedback-suggestions');
    expect(rest).toHaveTextContent('후속 일정 제안');
    expect(within(rest).getAllByTestId('assistant-suggestion')).toHaveLength(2);
    expect(rest).toHaveTextContent('다른금속(가상)');
  });
});
