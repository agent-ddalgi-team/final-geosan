// #1002(PM 결정 2026-11-29) 기업 상세 › 머리 꼬리표 "클레임 · 11/26": 상세 응답의 "들은 답"(records.salesStep.known)에서
// 가장 최근 걸린 부분이 클레임일 때만 보이는지, 누르면 "기록" 칸으로 내려가는지, 따로 요청을 보내지 않는지 본다.
// 서버 호출은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 · 값은 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import OpportunityDetailPage from '../OpportunityDetailPage';
import {
  getActivity,
  getContacts,
  getMonthSpend,
  getOpportunityDetail,
  getPeers,
  getSalesQuestions,
} from '../../api/client';
import type { Envelope, KnownSalesAnswer, OpportunityDetail } from '../../api/types';
import { FrameContext } from '../../components/frame/FrameContext';
import type { FrameValue } from '../../components/frame/FrameContext';
import detailFixture from '../../test/fixtures/opportunity-detail-apjeong.json';

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  getOpportunityDetail: vi.fn(),
  getActivity: vi.fn(),
  getPeers: vi.fn(),
  getSalesQuestions: vi.fn(),
  getContacts: vi.fn(),
  getMonthSpend: vi.fn(),
}));

const mockedGet = vi.mocked(getOpportunityDetail);
const fixtureData = detailFixture.data as unknown as OpportunityDetail;
const META = { updatedAt: '2026-11-29T09:00:00+09:00' };

function answer(overrides: Partial<KnownSalesAnswer>): KnownSalesAnswer {
  return {
    questionId: 'REACTION_BAD',
    question: '어느 부분이 걸렸나요?',
    answerId: 'CLAIM',
    answer: '클레임(불량·납기)',
    at: '2026-11-26',
    by: 'staff-a',
    ...overrides,
  };
}

/** 들은 답이 known인 상세 응답. */
function reply(known: KnownSalesAnswer[] | null): Envelope<OpportunityDetail> {
  const records =
    known === null
      ? fixtureData.records
      : {
          ...fixtureData.records,
          salesStep: {
            code: 'REACHED' as const,
            since: '2026-11-20',
            overridden: false,
            known,
            openQuestions: [],
          },
        };
  return { data: { ...fixtureData, records }, meta: META };
}

function renderPage() {
  const value: FrameValue = {
    config: null,
    staffKey: 'staff-a',
    setStaffKey: () => {},
    canRecord: true,
    setBannerMeta: () => {},
    setPageTitle: () => {},
    dockSlot: null,
    narrowDevice: false,
  };
  render(
    <MemoryRouter initialEntries={['/opportunities/opp-1']}>
      <FrameContext.Provider value={value}>
        <Routes>
          <Route path="/opportunities/:oppId" element={<OpportunityDetailPage />} />
        </Routes>
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockedGet.mockReset();
  vi.mocked(getActivity).mockResolvedValue({
    data: [
      { at: '2026-11-26T14:00:00+09:00', actor: 'staff-a', kind: 'NOTE', summary: '소개서 보냄' },
    ],
    meta: META,
  });
  vi.mocked(getPeers).mockRejectedValue(new Error('비슷한 회사는 이 시험에서 보지 않는다'));
  vi.mocked(getSalesQuestions).mockRejectedValue(new Error('질문 파일은 이 시험에서 쓰지 않는다'));
  vi.mocked(getContacts).mockResolvedValue({ data: { contacts: [] }, meta: META });
  vi.mocked(getMonthSpend).mockResolvedValue({
    data: { month: { usedUsd: 1, limitUsd: 50, usedCalls: 1, limitCalls: 3000 } },
    meta: META,
  });
});

describe('기업 상세 › 머리 클레임 꼬리표 (#1002)', () => {
  it('Given 들은 답의 가장 최근 걸린 부분이 클레임(11/26) When 상세를 열면 Then 이름 옆에 "클레임 · 11/26"이 보이고 상세는 한 번만 읽는다', async () => {
    mockedGet.mockResolvedValue(
      reply([
        answer({ questionId: 'REACTION', answerId: 'NEGATIVE', answer: '부정적' }),
        answer({}),
      ]),
    );
    renderPage();
    await screen.findByTestId('opportunity-detail');
    const line = screen.getByTestId('detail-name-line');
    const tag = within(line).getByTestId('detail-claim-tag');
    expect(tag).toHaveTextContent(/^클레임 · 11\/26$/);
    const name = within(line).getByTestId('detail-company-name');
    expect(name.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 꼬리표 때문에 상세나 다른 창구를 한 번 더 읽지 않는다.
    expect(mockedGet).toHaveBeenCalledTimes(1);
  });

  it('Given 그 뒤 긍정적인 접촉이 있어도 걸린 부분의 가장 최근 답이 클레임 When 상세를 열면 Then 꼬리표는 클레임을 남긴 날짜로 보인다', async () => {
    mockedGet.mockResolvedValue(
      reply([
        answer({
          questionId: 'REACTION',
          answerId: 'POSITIVE',
          answer: '긍정적',
          at: '2026-11-28',
        }),
        answer({ at: '2026-11-10' }),
      ]),
    );
    renderPage();
    expect(await screen.findByTestId('detail-claim-tag')).toHaveTextContent(/^클레임 · 11\/10$/);
  });

  it('Given 가장 최근 걸린 부분이 가격 When 상세를 열면 Then 꼬리표가 없다', async () => {
    mockedGet.mockResolvedValue(
      reply([
        answer({ questionId: 'REACTION', answerId: 'NEGATIVE', answer: '부정적' }),
        answer({ answerId: 'PRICE', answer: '가격' }),
      ]),
    );
    renderPage();
    await screen.findByTestId('opportunity-detail');
    expect(screen.queryByTestId('detail-claim-tag')).not.toBeInTheDocument();
  });

  it('Given 들은 답이 하나도 없는 회사 When 상세를 열면 Then 꼬리표가 없다', async () => {
    mockedGet.mockResolvedValue(reply([]));
    renderPage();
    await screen.findByTestId('opportunity-detail');
    expect(screen.queryByTestId('detail-claim-tag')).not.toBeInTheDocument();
  });

  it('Given 들은 답 칸이 없는 옛 응답 When 상세를 열면 Then 꼬리표가 없다', async () => {
    mockedGet.mockResolvedValue(reply(null));
    renderPage();
    await screen.findByTestId('opportunity-detail');
    expect(screen.queryByTestId('detail-claim-tag')).not.toBeInTheDocument();
  });

  it('Given 클레임 꼬리표 When 누르면 Then 같은 화면 "기록" 칸의 제목으로 내려간다', async () => {
    mockedGet.mockResolvedValue(reply([answer({})]));
    renderPage();
    await screen.findByTestId('opportunity-detail');
    const records = screen.getByTestId('detail-records');
    const heading = within(records).getByRole('heading', { level: 2, name: '기록' });
    const scrolled = vi.fn();
    heading.scrollIntoView = scrolled;
    await userEvent.click(screen.getByTestId('detail-claim-tag'));
    expect(scrolled).toHaveBeenCalledTimes(1);
  });
});
