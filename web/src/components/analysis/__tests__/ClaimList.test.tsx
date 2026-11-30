// #1002 영업 분석 › 상대 반응 카드 바로 아래 "클레임이 있었던 거래처".
// 상대 반응 카드(ReactionAnalysis)를 통째로 그려서 본다: 카드가 읽은 같은 응답으로 그리는지(요청이 늘지 않는지),
// 회사별 묶음 · 최근 순 · 건수 · 날짜 · 산업/공정, 0건 · 읽기 실패 때 구역이 없는지, [더 보기], 회사 링크.
// 요청 함수만 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 이름·숫자는 모두 가상이다.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ReactionAnalysis from '../ReactionAnalysis';
import { claimCompanies, claimContacts } from '../claimMath';
import { getSalesReactions } from '../../../api/salesAnalysis';
import type { SalesReactions } from '../../../api/salesAnalysis';
import { getSalesQuestions } from '../../../api/client';
import { CLAIM_SAMPLE, claimSampleOfCompanies } from '../../../test/claimSample';
import { REACTION_QUESTIONS, REACTION_SAMPLE } from '../../../test/reactionSample';
import { tagPalette } from '../../../theme/tokens';

vi.mock('../../../api/salesAnalysis', async (original) => ({
  ...(await original<typeof import('../../../api/salesAnalysis')>()),
  getSalesReactions: vi.fn(),
}));
vi.mock('../../../api/client', async (original) => ({
  ...(await original<typeof import('../../../api/client')>()),
  getSalesQuestions: vi.fn(),
}));

const PERIOD = { from: '2026-09-01', to: '2026-11-29' };

function given(data: SalesReactions, questions: 'ok' | 'fail' = 'ok') {
  vi.mocked(getSalesReactions).mockResolvedValue({ data, meta: {} } as never);
  if (questions === 'ok') {
    vi.mocked(getSalesQuestions).mockResolvedValue({ data: REACTION_QUESTIONS, meta: {} } as never);
  } else {
    vi.mocked(getSalesQuestions).mockRejectedValue(new Error('질문 묶음을 못 읽음'));
  }
}

function renderCard() {
  return render(
    <MemoryRouter>
      <ReactionAnalysis period={PERIOD} reloadKey={0} />
    </MemoryRouter>,
  );
}

/** 구역의 줄을 위에서부터, 칸 글자로. */
function rowTexts(): string[][] {
  return screen
    .getAllByTestId('claim-list-row')
    .map((row) => [...row.children].map((cell) => cell.textContent ?? ''));
}

/** 클레임 접촉만 남긴 응답(같은 회사 2건). 전체 묶음 건수도 맞춘다. */
function oneCompanyTwoClaims(): SalesReactions {
  const contacts = CLAIM_SAMPLE.contacts.filter(
    (contact) => contact.oppId === 'opp-r' && contact.bad === 'CLAIM',
  );
  const group = {
    answeredCount: 2,
    positive: 0,
    neutral: 0,
    negative: 2,
    good: [],
    bad: [{ answerId: 'CLAIM', count: 2 }],
  };
  return {
    ...CLAIM_SAMPLE,
    basis: { minSampleForRatio: 10, contactCount: 2, answeredCount: 2 },
    total: group,
    byIndustry: [{ industry: '자동차 부품', ...group }],
    byProcess: [{ processCode: 'NICKEL_PLATING', processName: '니켈도금', ...group }],
    contacts,
  };
}

describe('영업 분석 › 클레임이 있었던 거래처 (#1002)', () => {
  afterEach(() => vi.clearAllMocks());

  it('Given 한 회사에 클레임 접촉 2건 When 카드를 열면 Then 카드 바로 아래에 "기간 안 클레임 2건 · 1곳"과 그 회사 한 줄이 보인다', async () => {
    given(oneCompanyTwoClaims());
    renderCard();
    const list = await screen.findByTestId('claim-list');
    expect(within(list).getByRole('heading', { level: 2 })).toHaveTextContent(
      /^클레임이 있었던 거래처$/,
    );
    expect(screen.getByTestId('claim-list-summary')).toHaveTextContent(
      /^기간 안 클레임 2건 · 1곳$/,
    );
    // 회사 이름 · "클레임 2건" · 가장 최근 것 · (작은 글) 그 전 날짜 · 산업/공정 이름
    expect(rowTexts()).toEqual([
      ['R테크(가상)', '클레임 2건', '최근 11/26 메일그 전 11/12 통화', '자동차 부품 · 니켈도금'],
    ]);
    expect(screen.getByTestId('claim-list-latest')).toHaveTextContent(/^최근 11\/26 메일$/);
    expect(screen.getByTestId('claim-list-earlier')).toHaveTextContent(/^그 전 11\/12 통화$/);
    // 구역은 상대 반응 카드 다음에 온다(카드 안이 아니다).
    const card = screen.getByTestId('reaction-card');
    expect(card).not.toContainElement(list);
    expect(card.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.nextElementSibling).toBe(list);
    // 카드가 읽은 응답을 같이 쓴다: 반응 창구는 한 번만 불렀다.
    expect(vi.mocked(getSalesReactions)).toHaveBeenCalledTimes(1);
  });

  it('Given 클레임이 세 회사에서 4건 When 카드를 열면 Then 가장 최근 클레임이 최근인 회사부터 줄이 놓이고 클레임이 아닌 접촉은 빠진다', async () => {
    given(CLAIM_SAMPLE);
    renderCard();
    await screen.findByTestId('claim-list');
    expect(screen.getByTestId('claim-list-summary')).toHaveTextContent(
      /^기간 안 클레임 4건 · 3곳$/,
    );
    expect(rowTexts()).toEqual([
      ['R테크(가상)', '클레임 2건', '최근 11/26 메일그 전 11/12 통화', '자동차 부품 · 니켈도금'],
      [
        'S전자(가상)',
        '클레임 1건',
        '최근 11/21 통화',
        '전기·전자 · 아연도금(전기아연도금) · 니켈도금',
      ],
      // 산업 · 공정이 아직 없는 회사는 "—".
      ['T기계(가상)', '클레임 1건', '최근 11/3 대면', '—'],
    ]);
    // 걸린 부분이 가격인 회사(M정밀)는 줄이 없다. 1건뿐인 회사는 "그 전" 작은 글이 없다.
    expect(screen.queryByText('M정밀(가상)')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('claim-list-earlier')).toHaveLength(1);
  });

  it('Given 클레임 4건 When 카드와 구역을 함께 보면 Then 구역의 건수는 카드 "부정 평가 요인 › 클레임" 건수와 같다', async () => {
    given(CLAIM_SAMPLE);
    renderCard();
    await screen.findByTestId('claim-list');
    await screen.findByText('클레임(불량·납기)');
    const legend = within(screen.getByTestId('reaction-pie-bad'))
      .getAllByTestId('reaction-pie-bad-legend-row')
      .find((row) => row.getAttribute('data-key') === 'CLAIM');
    // 카드의 건수는 서버가 센 값(전체 묶음의 걸린 부분)이다.
    const cardCount = Number(/(\d+)건/.exec(legend?.textContent ?? '')?.[1]);
    const listCount = Number(
      /클레임 (\d+)건/.exec(screen.getByTestId('claim-list-summary').textContent ?? '')?.[1],
    );
    expect(cardCount).toBe(4);
    expect(listCount).toBe(cardCount);
    // 줄마다 적힌 건수를 더해도 같다.
    const rowSum = screen
      .getAllByTestId('claim-list-count')
      .reduce((sum, tag) => sum + Number(/(\d+)건/.exec(tag.textContent ?? '')?.[1]), 0);
    expect(rowSum).toBe(cardCount);
    // 카드에서 그 조각을 눌렀을 때 펼쳐지는 접촉 줄 수와도 같다.
    await userEvent.click(legend as HTMLElement);
    expect(screen.getAllByTestId('reaction-detail-contact')).toHaveLength(cardCount);
  });

  it('Given 산업 하나만 골라 보는 중 When 구역을 보면 Then 구역은 그대로 기간 안 전체 클레임을 보인다', async () => {
    given(CLAIM_SAMPLE);
    renderCard();
    await screen.findByTestId('claim-list');
    await userEvent.click(screen.getAllByTestId('reaction-split-only')[1]);
    expect(screen.getByTestId('reaction-scope-chip')).toHaveTextContent('전기·전자만 보는 중');
    expect(screen.getByTestId('claim-list-summary')).toHaveTextContent(
      /^기간 안 클레임 4건 · 3곳$/,
    );
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(3);
  });

  it('Given 클레임 접촉이 없는 응답 When 카드를 열면 Then 구역을 그리지 않는다(빈 안내도 없다)', async () => {
    // 이 가상 응답의 접촉 줄에는 걸린 부분이 가격인 접촉만 있다.
    given(REACTION_SAMPLE);
    renderCard();
    await screen.findByTestId('reaction-pies');
    expect(screen.queryByTestId('claim-list')).not.toBeInTheDocument();
    expect(screen.queryByText('클레임이 있었던 거래처')).not.toBeInTheDocument();
  });

  it('Given 반응을 남긴 접촉이 0건 When 카드를 열면 Then 카드의 빈 안내만 있고 구역은 없다', async () => {
    given({
      ...REACTION_SAMPLE,
      basis: { minSampleForRatio: 10, contactCount: 3, answeredCount: 0 },
      total: { answeredCount: 0, positive: 0, neutral: 0, negative: 0, good: [], bad: [] },
      byIndustry: [],
      byProcess: [],
      contacts: [],
    });
    renderCard();
    await screen.findByTestId('reaction-empty');
    expect(screen.queryByTestId('claim-list')).not.toBeInTheDocument();
  });

  it('Given 반응 읽기가 실패 When 카드를 열면 Then 실패 안내는 카드 하나에만 있고 구역은 없다 And [다시 시도]로 읽히면 구역이 나타난다', async () => {
    vi.mocked(getSalesReactions).mockRejectedValueOnce(new Error('서버 오류'));
    vi.mocked(getSalesQuestions).mockResolvedValue({ data: REACTION_QUESTIONS, meta: {} } as never);
    renderCard();
    await screen.findByTestId('reaction-error');
    expect(screen.queryByTestId('claim-list')).not.toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    // When
    vi.mocked(getSalesReactions).mockResolvedValue({ data: CLAIM_SAMPLE, meta: {} } as never);
    await userEvent.click(screen.getByTestId('reaction-retry'));
    // Then
    expect(await screen.findByTestId('claim-list-summary')).toHaveTextContent(
      '기간 안 클레임 4건 · 3곳',
    );
  });

  it('Given 읽는 중 When 아직 응답이 없으면 Then 구역은 없다', () => {
    vi.mocked(getSalesReactions).mockReturnValue(new Promise(() => {}) as never);
    vi.mocked(getSalesQuestions).mockReturnValue(new Promise(() => {}) as never);
    renderCard();
    expect(screen.getByTestId('reaction-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('claim-list')).not.toBeInTheDocument();
  });

  it('Given 클레임 회사 줄 When 회사 이름을 보면 Then 그 회사 기업 상세로 가는 링크다', async () => {
    given(CLAIM_SAMPLE);
    renderCard();
    await screen.findByTestId('claim-list');
    const links = screen.getAllByTestId('claim-list-link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/opportunities/opp-r',
      '/opportunities/opp-s',
      '/opportunities/opp-t',
    ]);
    expect(screen.getByRole('link', { name: 'R테크(가상) 상세 보기' })).toBe(links[0]);
  });

  it('Given 클레임 회사가 10곳 When 구역을 보면 Then 앞 8곳과 "더 보기 (2곳)"이 보이고 누르면 10곳이 모두 보인다', async () => {
    given(claimSampleOfCompanies(10));
    renderCard();
    await screen.findByTestId('claim-list');
    expect(screen.getByTestId('claim-list-summary')).toHaveTextContent(
      /^기간 안 클레임 10건 · 10곳$/,
    );
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(8);
    expect(rowTexts()[0][0]).toBe('거래처1(가상)');
    expect(rowTexts()[7][0]).toBe('거래처8(가상)');
    const more = screen.getByTestId('claim-list-more');
    expect(more).toHaveTextContent(/^더 보기 \(2곳\)$/);
    // When
    await userEvent.click(more);
    // Then
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(10);
    expect(screen.queryByTestId('claim-list-more')).not.toBeInTheDocument();
  });

  it('Given 클레임 회사가 딱 8곳 When 구역을 보면 Then [더 보기]가 없다', async () => {
    given(claimSampleOfCompanies(8));
    renderCard();
    await screen.findByTestId('claim-list');
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(8);
    expect(screen.queryByTestId('claim-list-more')).not.toBeInTheDocument();
  });

  it('Given 꼬리 질문 묶음 When 구역의 안내 글을 보면 Then 보기 글은 질문 묶음의 "걸린 부분" 보기 이름을 쓴다', async () => {
    const renamed = {
      ...REACTION_QUESTIONS,
      questions: REACTION_QUESTIONS.questions.map((question) =>
        question.questionId === 'REACTION_BAD'
          ? {
              ...question,
              answers: question.answers.map((answer) =>
                answer.answerId === 'CLAIM' ? { ...answer, label: '클레임(바꾼 보기 글)' } : answer,
              ),
            }
          : question,
      ),
    };
    vi.mocked(getSalesReactions).mockResolvedValue({ data: CLAIM_SAMPLE, meta: {} } as never);
    vi.mocked(getSalesQuestions).mockResolvedValue({ data: renamed, meta: {} } as never);
    renderCard();
    await screen.findByTestId('claim-list');
    await screen.findAllByText(/클레임\(바꾼 보기 글\)/);
    expect(screen.getByTestId('claim-list-hint')).toHaveTextContent(
      /^부정 평가 요인 › 클레임\(바꾼 보기 글\)로 남긴 접촉을 회사별로 모았습니다 · 최근 클레임부터$/,
    );
  });

  it('Given 질문 묶음을 못 읽음 When 구역을 보면 Then 줄과 건수는 그대로이고 안내 글만 보기 id로 보인다', async () => {
    given(CLAIM_SAMPLE, 'fail');
    renderCard();
    await screen.findByTestId('claim-list');
    expect(screen.getByTestId('claim-list-summary')).toHaveTextContent('기간 안 클레임 4건 · 3곳');
    expect(screen.getAllByTestId('claim-list-row')).toHaveLength(3);
    expect(screen.getByTestId('claim-list-hint')).toHaveTextContent('부정 평가 요인 › CLAIM');
  });

  it('Given 줄의 "클레임 n건" 꼬리표 When 모양을 보면 Then 주의색이고 글자가 함께 있다(색만으로 가르지 않는다)', async () => {
    given(CLAIM_SAMPLE);
    renderCard();
    await screen.findByTestId('claim-list');
    const tag = screen.getAllByTestId('claim-list-count')[0];
    expect(tag).toHaveTextContent(/^클레임 2건$/);
    expect(tag).toHaveStyle({ background: tagPalette.warn.bg, color: tagPalette.warn.fg });
  });
});

describe('클레임 접촉 고르기 · 회사별 묶기 (#1002 계산)', () => {
  it('Given 접촉 줄 When 클레임만 고르면 Then 부정적 반응에 걸린 부분이 클레임인 접촉만 남는다(서버가 세는 규칙과 같다)', () => {
    const [first] = CLAIM_SAMPLE.contacts;
    const contacts = [
      first,
      // 서버는 보내지 않는 모양이지만, 부정적이 아닌 접촉의 값은 세지 않는다.
      { ...first, oppId: 'opp-x', reaction: 'POSITIVE' },
      { ...first, oppId: 'opp-y', bad: 'PRICE' },
      { ...first, oppId: 'opp-z', bad: null },
    ];
    expect(claimContacts(contacts).map((contact) => contact.oppId)).toEqual(['opp-r']);
  });

  it('Given 날짜가 뒤섞인 접촉 줄 When 회사별로 묶으면 Then 회사도 회사 안의 접촉도 최근 날짜부터다', () => {
    const shuffled = [...CLAIM_SAMPLE.contacts].reverse();
    const companies = claimCompanies(shuffled);
    expect(companies.map((company) => company.name)).toEqual([
      'R테크(가상)',
      'S전자(가상)',
      'T기계(가상)',
    ]);
    expect(companies[0].contacts.map((contact) => contact.day)).toEqual([
      '2026-11-26',
      '2026-11-12',
    ]);
  });

  it('Given 가장 최근 클레임이 같은 날인 두 회사 When 묶으면 Then 서버가 준 순서 그대로다', () => {
    const [first] = CLAIM_SAMPLE.contacts;
    const companies = claimCompanies([
      { ...first, oppId: 'opp-a', name: 'A금속(가상)' },
      { ...first, oppId: 'opp-b', name: 'B금속(가상)' },
    ]);
    expect(companies.map((company) => company.oppId)).toEqual(['opp-a', 'opp-b']);
  });

  it('Given 클레임 접촉이 없는 줄 When 묶으면 Then 빈 목록이다', () => {
    expect(claimCompanies(REACTION_SAMPLE.contacts)).toEqual([]);
    expect(claimCompanies([])).toEqual([]);
  });
});
