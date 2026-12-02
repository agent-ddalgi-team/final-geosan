// #1002(PM 결정 2026-11-29) 기업 상세 머리 › 이름 옆 꼬리표 "클레임 · 11/26".
// 상세가 받는 "들은 답"(질문마다 가장 최근 답 하나)으로만 판단한다: 가장 최근 걸린 부분이 클레임일 때만 보이고,
// 건수는 셀 수 없어 "n건"이라고 쓰지 않는다. 서버 호출(getMonthSpend)은 가짜로 바꾼 확인이다(실제 서버 연결 확인 아님).
// 회사 · 값은 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { getMonthSpend } from '../../../api/client';
import type { DetailHeader, KnownSalesAnswer } from '../../../api/types';
import detailFixture from '../../../test/fixtures/opportunity-detail-apjeong.json';
import { opinionNudge } from '../../../theme/tokens';
import { FrameContext } from '../../frame/FrameContext';
import { latestClaim } from '../ClaimTag';
import HeaderSection from '../HeaderSection';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  getMonthSpend: vi.fn(),
}));

const base = detailFixture.data.header as unknown as DetailHeader;

function known(overrides: Partial<KnownSalesAnswer> = {}): KnownSalesAnswer {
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

function renderHeader(claim?: KnownSalesAnswer | null) {
  render(
    <MemoryRouter>
      <FrameContext.Provider
        value={{
          config: null,
          // 보기 전용 담당자도 꼬리표를 본다(읽기만 하는 표시다). 이번 달 AI 사용 줄은 이 시험에서 그리지 않는다.
          staffKey: null,
          setStaffKey: () => {},
          canRecord: false,
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <HeaderSection
          oppId="opp-1"
          onReload={() => {}}
          header={{ ...base, title: 'R테크(가상) · 육각볼트 니켈도금' }}
          bookmark={null}
          onBookmarkChanged={() => {}}
          claim={claim}
        />
        <h2 id="detail-records-heading">기록</h2>
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(getMonthSpend).mockReset();
  vi.mocked(getMonthSpend).mockResolvedValue({
    data: { month: { usedUsd: 1, limitUsd: 50, usedCalls: 1, limitCalls: 3000 } },
    meta: { updatedAt: '2026-11-29T10:00:00+09:00' },
  });
});

describe('들은 답에서 클레임 찾기 (#1002)', () => {
  it('Given 가장 최근 걸린 부분이 클레임 When 찾으면 Then 그 답(날짜 포함)을 돌려준다', () => {
    const answers = [
      known({ questionId: 'REACTION', answerId: 'NEGATIVE', answer: '부정적' }),
      known(),
    ];
    expect(latestClaim(answers)).toEqual(known());
  });

  it('Given 가장 최근 걸린 부분이 가격 When 찾으면 Then 없다', () => {
    expect(latestClaim([known({ answerId: 'PRICE', answer: '가격' })])).toBeNull();
  });

  it('Given 다른 질문의 보기 id가 우연히 CLAIM When 찾으면 Then 걸린 부분 질문이 아니라서 없다', () => {
    expect(latestClaim([known({ questionId: 'OTHER_QUESTION' })])).toBeNull();
  });

  it('Given 들은 답이 없거나 값이 없음 When 찾으면 Then 없다', () => {
    expect(latestClaim([])).toBeNull();
    expect(latestClaim(null)).toBeNull();
    expect(latestClaim(undefined)).toBeNull();
  });
});

describe('상세 머리 — 클레임 꼬리표 (#1002)', () => {
  it('Given 가장 최근 걸린 부분이 클레임(11/26) When 머리 Then 이름 옆 꼬리표 줄에 "클레임 · 11/26"이 주의색으로 보이고 "n건"이라고 쓰지 않는다', () => {
    renderHeader(known());
    const tag = screen.getByTestId('detail-claim-tag');
    expect(tag).toHaveTextContent(/^클레임 · 11\/26$/);
    expect(tag).not.toHaveTextContent('건');
    expect(tag).toHaveStyle({ background: opinionNudge.bg, color: opinionNudge.fg });
    // 이름 줄 안, 이름(h1) 다음 · 대응 꼬리표 앞에 있다.
    const line = screen.getByTestId('detail-name-line');
    expect(within(line).getByTestId('detail-claim-tag')).toBe(tag);
    const name = screen.getByRole('heading', { level: 1 });
    expect(name).toHaveTextContent(/^R테크\(가상\)$/);
    expect(name.compareDocumentPosition(tag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const meta = screen.getByTestId('detail-meta');
    expect(tag.compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // 보기 글은 서버가 준 답 이름을 쓴다(손을 올렸을 때 · 읽어 주는 말).
    expect(tag).toHaveAttribute(
      'title',
      '가장 최근 부정 평가 요인은 클레임(불량·납기)입니다(11/26 접촉). 선택하면 해당 접촉 기록이 표시됩니다.',
    );
    expect(screen.getByRole('button', { name: /^클레임 · 11\/26 — / })).toBe(tag);
  });

  it('Given 클레임 꼬리표 When 누르면 Then 같은 화면의 "기록" 칸 제목으로 내려간다(저장 · 요청 없음)', async () => {
    renderHeader(known());
    const heading = screen.getByRole('heading', { level: 2, name: '기록' });
    const scrolled = vi.fn();
    heading.scrollIntoView = scrolled;
    await userEvent.click(screen.getByTestId('detail-claim-tag'));
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(scrolled).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('Given 클레임이 없음 When 머리 Then 꼬리표를 그리지 않는다', () => {
    renderHeader(null);
    expect(screen.queryByTestId('detail-claim-tag')).not.toBeInTheDocument();
    expect(screen.getByTestId('detail-name-line')).not.toHaveTextContent('클레임');
  });

  it('Given 값을 넘기지 않은 옛 쓰임 When 머리 Then 꼬리표가 없고 다른 꼬리표는 그대로다', () => {
    renderHeader(undefined);
    expect(screen.queryByTestId('detail-claim-tag')).not.toBeInTheDocument();
    expect(screen.getByTestId('detail-meta')).toBeInTheDocument();
  });
});
