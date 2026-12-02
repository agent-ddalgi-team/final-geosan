// #824 "AI 분석 피드백" 카드: 저장본을 먼저 읽고(AI 호출 없음), 실패를 먼저 근거 숫자와 함께 보이며,
// 스위치가 꺼져 있거나 보기 전용이면 단추가 잠기고, [AI 분석 요청 유료]를 눌러야 받는다(#981: 💰 대신 "유료" 꼬리표). 숫자는 가상이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AnalysisFeedbackCard from '../AnalysisFeedbackCard';
import { getSalesFeedback, requestSalesFeedback } from '../../../api/salesAnalysis';
import type { AnalysisFeedback, FeedbackState } from '../../../api/salesAnalysis';
import { FrameContext } from '../../frame/FrameContext';
import type { ConfigUi } from '../../../api/types';
import fixture from '../../../test/fixtures/config-ui.json';

vi.mock('../../../api/salesAnalysis', async (original) => ({
  ...(await original<typeof import('../../../api/salesAnalysis')>()),
  getSalesFeedback: vi.fn(),
  requestSalesFeedback: vi.fn(),
}));

const config = (fixture as unknown as { data: ConfigUi }).data;
const PERIOD = { from: '2026-10-01', to: '2026-10-31' };

const FEEDBACK: AnalysisFeedback = {
  feedbackId: 'feedback-1',
  periodFrom: '2026-10-01',
  periodTo: '2026-10-31',
  generatedAt: '2026-11-17T01:00:00Z',
  generatedBy: 'park-lee',
  model: 'gpt-6.1-sol',
  promptVersion: '[지시문 버전] analysis-v1',
  inputHash: 'abc',
  costUsd: 0.0042,
  failure: {
    where: [{ text: '견적 단계에서 3곳이 빠졌다.', evidence: ['자료·견적: 3곳'] }],
    why: [{ text: '가격이 가장 많았다.', evidence: ['PRICE: 3건'] }],
    signals: [],
    vsSuccess: [],
    next: [{ text: '견적 전에 물량을 확인한다.', evidence: ['PRICE: 3건'] }],
  },
  success: {
    where: [],
    why: [{ text: '방문이 빨랐다.', evidence: ['첫 방문 2번째'] }],
    signals: [],
  },
  next: [{ text: '방문을 앞당긴다.', evidence: ['성사 3곳'] }],
  heldBack: ['답별 칸은 표본 부족이라 판단 보류'],
  comparedToPrevious: {
    previousFrom: '2026-08-31',
    previousTo: '2026-09-30',
    rows: [
      { key: 'CONTACTED', current: 12, previous: 9 },
      { key: 'WON', current: 3, previous: 3 },
    ],
  },
  aiGenerated: true,
};

function stateOf(overrides: Partial<FeedbackState>): { data: FeedbackState; meta: never } {
  return {
    data: { feedback: null, current: false, switchOn: true, ...overrides },
    meta: {} as never,
  };
}

function renderCard(staffKey: string | null = 'park-lee') {
  render(
    <FrameContext.Provider
      value={{
        config,
        staffKey,
        setStaffKey: () => {},
        canRecord: staffKey !== null && staffKey !== 'viewer',
        setBannerMeta: () => {},
        setPageTitle: () => {},
      }}
    >
      <AnalysisFeedbackCard period={PERIOD} />
    </FrameContext.Provider>,
  );
}

beforeEach(() => {
  vi.mocked(getSalesFeedback).mockReset();
  vi.mocked(requestSalesFeedback).mockReset();
});

it('저장본의 결과는 먼저 보이고 근거와 판단 보류는 기본으로 접히며 AI를 호출하지 않는다', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(stateOf({ feedback: FEEDBACK, current: true }));
  renderCard();
  const failure = await screen.findByTestId('feedback-failure');
  expect(within(failure).getByText('가격이 가장 많았다.')).toBeInTheDocument();
  const support = screen.getByTestId('feedback-support-toggle');
  expect(support).not.toHaveAttribute('open');
  expect(within(support).getAllByTestId('feedback-evidence')[0]).not.toBeVisible();
  expect(within(support).getByTestId('feedback-held-back')).not.toBeVisible();
  await userEvent.click(within(support).getByText('분석 근거 및 판단 보류'));
  expect(support).toHaveAttribute('open');
  expect(within(support).getAllByTestId('feedback-evidence')[0]).toHaveTextContent(
    '자료·견적: 3곳',
  );
  expect(within(support).getAllByTestId('feedback-evidence')[0]).toBeVisible();
  // 실패 구역이 성공 구역보다 앞에 있다.
  const success = screen.getByTestId('feedback-success');
  expect(failure.compareDocumentPosition(success) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByTestId('feedback-ai-tag')).toHaveTextContent('AI 생성 · 담당자 검토 필요');
  expect(screen.getByTestId('feedback-held-back')).toHaveTextContent('표본 부족이라 판단 보류');
  expect(screen.getByTestId('feedback-compared')).toHaveTextContent('접촉 12 (↑3)');
  expect(screen.getByTestId('feedback-compared')).toHaveTextContent('성사 3 (—)');
  // 다시 받는 것도 돈이 들어 "유료" 꼬리표가 붙는다(#981, 💰 대신).
  const refresh = screen.getByTestId('feedback-request');
  expect(refresh).toHaveAccessibleName('재분석 요청 유료');
  expect(within(refresh).getByTestId('paid-tag')).toHaveTextContent(/^유료$/);
  expect(refresh).not.toHaveTextContent('💰');
  expect(requestSalesFeedback).not.toHaveBeenCalled();
});

it('기록이 바뀌었으면 "분석 이후 기록 변경"를 보인다', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(
    stateOf({ feedback: FEEDBACK, current: false }),
  );
  renderCard();
  expect(await screen.findByTestId('feedback-stale')).toHaveTextContent('분석 이후 기록 변경');
});

it('[AI 분석 요청 유료]를 누르면 받아서 보인다', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(stateOf({}));
  vi.mocked(requestSalesFeedback).mockResolvedValueOnce({
    data: { feedback: FEEDBACK, reused: false },
    meta: {} as never,
  });
  renderCard();
  const button = await screen.findByTestId('feedback-request');
  await waitFor(() => expect(button).toBeEnabled());
  expect(button).toHaveAccessibleName('AI 분석 요청 유료');
  expect(within(button).getByTestId('paid-tag')).toHaveTextContent(/^유료$/);
  expect(button).not.toHaveTextContent('💰');
  await userEvent.click(button);
  expect(requestSalesFeedback).toHaveBeenCalledWith(PERIOD, false, 'park-lee');
  expect(await screen.findByTestId('feedback-failure')).toBeInTheDocument();
});

it('스위치가 꺼져 있으면 단추가 잠기고 안내가 보인다', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(stateOf({ switchOn: false }));
  renderCard();
  expect(await screen.findByTestId('feedback-switch-off')).toHaveTextContent(
    '영업 기록의 AI 전송 설정이 비활성화되어 있습니다.',
  );
  expect(screen.getByTestId('feedback-request')).toBeDisabled();
});

it('보기 전용이면 단추가 잠긴다', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(stateOf({}));
  renderCard('viewer');
  await waitFor(() => expect(getSalesFeedback).toHaveBeenCalled());
  expect(screen.getByTestId('feedback-request')).toBeDisabled();
});

it('Given 받은 분석 Then 위 카드에는 제목 · 요청 단추 · 후속 영업 제안, 아래 카드에는 거절 · 성과 요인이 모두 펼쳐져 있다 (#1057)', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(stateOf({ feedback: FEEDBACK, current: true }));
  renderCard();
  const reading = await screen.findByTestId('analysis-feedback-reading');
  const head = screen.getByTestId('analysis-feedback');
  expect(head).toHaveAttribute('data-feedback-state', 'ready');
  expect(within(head).getByTestId('feedback-request')).toBeInTheDocument();
  expect(within(head).getByTestId('feedback-next')).toHaveTextContent('방문을 앞당긴다.');
  expect(within(head).queryByTestId('feedback-failure')).toBeNull();
  // 아래 카드: 묶음 이름과 글이 접히지 않고 그대로 보인다.
  const columns = within(reading).getByTestId('feedback-columns');
  for (const text of [
    '거절 및 진행 정체 요인',
    '발생 단계',
    '견적 단계에서 3곳이 빠졌다.',
    '주요 원인',
    '가격이 가장 많았다.',
    '후속 조치',
    '견적 전에 물량을 확인한다.',
    '영업 성과 요인',
    '핵심 요인',
    '방문이 빨랐다.',
  ]) {
    expect(within(columns).getByText(text)).toBeVisible();
  }
  expect(within(reading).getByTestId('feedback-support-toggle')).not.toHaveAttribute('open');
  // 위 카드가 아래 카드보다 앞에 있다.
  expect(head.compareDocumentPosition(reading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('Given 저장된 분석이 없을 때 Then 요청 단추가 있는 위 카드만 있고 아래 카드는 없다 (#1057)', async () => {
  vi.mocked(getSalesFeedback).mockResolvedValueOnce(stateOf({ feedback: null }));
  renderCard();
  expect(await screen.findByText('저장된 AI 분석 결과가 없습니다.')).toBeInTheDocument();
  expect(screen.getByTestId('analysis-feedback')).toHaveAttribute('data-feedback-state', 'empty');
  expect(screen.queryByTestId('analysis-feedback-reading')).toBeNull();
});
