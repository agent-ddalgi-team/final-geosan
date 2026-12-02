// 오늘 정리 부품(#743). 요청 함수는 가짜로 바꾼 확인이며 실제 서버·실제 AI 연결 확인이 아니다.
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { getAssistantDaily } from '../../../api/assistant';
import type { DailyBrief } from '../../../api/assistant';
import { ApiError } from '../../../api/client';
import { assistantTexts as texts } from '../../../labels/ko';
import AssistantDaily from '../AssistantDaily';

vi.mock('../../../api/assistant', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/assistant')>()),
  getAssistantDaily: vi.fn(),
}));

const mockedDaily = vi.mocked(getAssistantDaily);

const brief: DailyBrief = {
  summary: '- 화 11/18 A정밀 방문 → 근처 1.5km B금속(관심)도 들르세요\n- 보류: C산업',
  sources: [
    { oppId: 'opp-1', name: 'A정밀' },
    { oppId: 'opp-2', name: 'B금속' },
  ],
  aiGenerated: true,
  day: '2026-11-14',
  generatedAt: '2026-11-14T00:00:00Z',
  reused: true,
};

function renderDaily() {
  return render(
    <MemoryRouter>
      <AssistantDaily staffKey="park-lee" />
    </MemoryRouter>,
  );
}

function apiError(kind: string, message: string) {
  return new ApiError(503, { message, nextAction: '', ref: 'r', kind });
}

describe('대시보드 › 오늘 확인할 것 › 오늘 정리 (#743)', () => {
  beforeEach(() => mockedDaily.mockReset());

  it('쓰는 동안 안내 한 줄, 받으면 글·"AI가 쓴 글 · 확인 필요"·근거 회사 링크가 보인다', async () => {
    mockedDaily.mockResolvedValue({ data: brief, meta: {} });
    renderDaily();
    expect(screen.getByTestId('assistant-daily-loading')).toHaveTextContent(texts.dailyLoading);
    const box = await screen.findByTestId('assistant-daily');
    expect(within(box).getByTestId('assistant-daily-mark')).toHaveTextContent(texts.dailyMark);
    expect(within(box).getByTestId('assistant-daily-text')).toHaveTextContent('B금속(관심)');
    const links = within(box).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/opportunities/opp-1',
      '/opportunities/opp-2',
    ]);
    expect(mockedDaily).toHaveBeenCalledWith('park-lee', expect.any(AbortSignal));
  });

  it('정리할 것이 없으면(ASSISTANT_NO_RECORDS) 아무것도 보이지 않는다', async () => {
    mockedDaily.mockRejectedValueOnce(
      apiError('ASSISTANT_NO_RECORDS', '오늘 정리할 것이 없습니다.'),
    );
    const { container } = renderDaily();
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(screen.queryByTestId('assistant-daily-error')).not.toBeInTheDocument();
  });

  it('한도를 넘는 등 받지 못하면 이유와 함께 한 줄로 알린다', async () => {
    mockedDaily.mockRejectedValueOnce(apiError('ASSISTANT_LIMIT', '오늘 질문 한도를 넘었습니다.'));
    renderDaily();
    const line = await screen.findByTestId('assistant-daily-error');
    expect(line).toHaveTextContent(texts.dailyFailed);
    expect(line).toHaveTextContent('오늘 질문 한도를 넘었습니다.');
    expect(screen.queryByTestId('assistant-daily')).not.toBeInTheDocument();
  });
});

describe('오늘 정리를 묶음·번호로 보인다 (#1044)', () => {
  beforeEach(() => mockedDaily.mockReset());

  const structured: DailyBrief = {
    ...brief,
    summary: [
      '# 먼저 할 일',
      '1. A정밀 — 견적 회신 확인 전화',
      '   이유: 12/1 견적 발송 뒤 회신 아직(1일 전), 관심 높음',
      '   첫마디: "보내 드린 견적 검토해 보셨을까요?"',
      '2. 놓친 일정 2곳 — B금속·A정밀공업 날짜 다시 잡기',
      '   이유: 기록에 없음',
      '# 같이 들를 곳',
      '- 12/3(목) A정밀 + B금속 1.5km',
    ].join('\n'),
    sources: [
      { oppId: 'opp-1', name: 'A정밀' },
      { oppId: 'opp-2', name: 'B금속' },
      { oppId: 'opp-3', name: 'A정밀공업' },
    ],
  };

  it('묶음 제목·번호·이유·첫마디로 나누고, 글 안의 회사 이름을 상세 링크로 바꾼다', async () => {
    mockedDaily.mockResolvedValue({ data: structured, meta: {} });
    renderDaily();
    const box = await screen.findByTestId('assistant-daily');
    const sections = within(box).getAllByTestId('assistant-daily-section');
    expect(sections).toHaveLength(2);
    expect(within(sections[0]).getByRole('heading')).toHaveTextContent('먼저 할 일');
    const steps = within(sections[0]).getAllByTestId('assistant-daily-step');
    expect(steps).toHaveLength(2);
    expect(steps[0]).toHaveTextContent('견적 회신 확인 전화');
    expect(within(steps[0]).getByTestId('assistant-daily-reason')).toHaveTextContent(
      `${texts.dailyReasonLabel} 12/1 견적 발송 뒤 회신 아직(1일 전), 관심 높음`,
    );
    expect(within(steps[0]).getByTestId('assistant-daily-opener')).toHaveTextContent(
      '“보내 드린 견적 검토해 보셨을까요?”',
    );
    // 이유만 있고 첫마디가 없는 줄은 첫마디 칸을 그리지 않는다.
    expect(within(steps[1]).queryByTestId('assistant-daily-opener')).not.toBeInTheDocument();
    // 긴 이름(A정밀공업)이 짧은 이름(A정밀)으로 잘리지 않는다.
    const stepLinks = within(steps[1]).getAllByRole('link');
    expect(stepLinks.map((link) => link.textContent)).toEqual(['B금속', 'A정밀공업']);
    expect(stepLinks[1]).toHaveAttribute('href', '/opportunities/opp-3');
    expect(within(sections[1]).getByTestId('assistant-daily-bullet')).toHaveTextContent(
      '12/3(목) A정밀 + B금속 1.5km',
    );
    // 이름이 글 안에서 링크가 되므로 아래 근거 회사 줄은 없다.
    expect(within(box).queryByTestId('assistant-daily-sources')).not.toBeInTheDocument();
  });

  it('제목 줄이 없는 옛 글은 지금처럼 글 그대로와 근거 회사 줄로 보인다', async () => {
    mockedDaily.mockResolvedValue({ data: brief, meta: {} });
    renderDaily();
    const box = await screen.findByTestId('assistant-daily');
    expect(within(box).queryByTestId('assistant-daily-section')).not.toBeInTheDocument();
    expect(within(box).getByTestId('assistant-daily-sources')).toBeInTheDocument();
  });
});
