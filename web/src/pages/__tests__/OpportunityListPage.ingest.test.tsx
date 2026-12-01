// 후보 찾기 화면(#316) 1차: 카드의 고른 이유·점수 전·들어온 날짜, 목록 머리 수집 요약.
// #987(PM 결정 2026-11-28): 거래처 후보 줄에서 "고른 이유"라는 줄 이름은 "추천 이유" 한 말로 합쳤고(글은 그대로 보인다),
// 들어온 날짜 꼬리표는 거래처 후보 줄에서 뺐다(관심 기업 줄에는 그대로 있다).
// "이번 수집만/전체" 전환은 없애고 정렬 "최근 들어온 순"으로 바꿨다(#516, 2026-11-09).
// 서버 호출(getOpportunities)은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다.
// [새 후보 가져오기] 단추와 조건 고르는 칸은 서버(POST /ingest)가 합쳐진 뒤 이어서 만든다(이 시험 범위 밖).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import OpportunityListPage from '../OpportunityListPage';
import { getOpportunities } from '../../api/client';
import type { Envelope, LatestIngest, OpportunityCard } from '../../api/types';
import { FrameContext } from '../../components/frame/FrameContext';
import { candidateSearch, cardRows } from '../../labels/ko';
import listFixture from '../../test/fixtures/opportunities-apjeong.json';

// 맨 위 "먼저 볼 후보"(#1027)는 목록과 따로 같은 요청 함수로 한 번 더 불러온다. 이 파일은 목록 요청의 횟수·순서를 보므로
// 그 칸은 비워 두고, 그 칸이 이 화면에 놓이는 것은 OpportunityListPage.top.test.tsx에서 진짜 부품으로 따로 본다.
vi.mock('../../components/list/TopCandidates', () => ({ default: () => null }));
vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  getOpportunities: vi.fn(),
}));

const mockedGet = vi.mocked(getOpportunities);
// 점수는 "근거 있음" 묶음 카드에만 보인다(#675). 가짜 응답의 A정밀은 거래 중이라 "끝난 회사" 묶음이므로,
// 점수 자리를 보는 이 검사들은 근거 있음 묶음의 카드로 바꿔 쓴다.
const apjeong = {
  ...listFixture.data[0],
  bucket: 'EVIDENCE_READY',
  bucketBasis: 'EVIDENCE_ENOUGH',
} as unknown as OpportunityCard;

/** 후보 찾기로 들어온 회사: 고른 이유가 있고 점수는 아직 없다. */
const found: OpportunityCard = {
  ...apjeong,
  oppId: 'opp-found',
  rank: 19,
  title: '새한볼트 · 볼트·너트',
  scoreDisplay: '--',
  scoreState: 'NONE',
  scoreS: null,
  pickReason: '볼트·너트를 만들어 전기아연도금이 필요할 가능성이 높음',
  isNewInLatestBatch: true,
  ingestedAt: '2026-11-20T01:00:00Z',
};

function reply(
  items: OpportunityCard[],
  latestIngest?: LatestIngest | null,
): Envelope<OpportunityCard[]> {
  return { data: items, meta: { total: items.length, ...(latestIngest ? { latestIngest } : {}) } };
}

const RUNNING: LatestIngest = {
  batchId: 'batch-1',
  status: 'RUNNING',
  scannedCount: 3672,
  pickedCount: 12,
  researchDoneCount: 3,
};

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderPage(initial = '/opportunities') {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <FrameContext.Provider
        value={{
          config: null,
          staffKey: 'park-lee',
          setStaffKey: () => {},
          canRecord: true,
          setBannerMeta: () => {},
          setPageTitle: () => {},
        }}
      >
        <OpportunityListPage />
        <LocationProbe />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
}

describe('추천 목록 · 후보 찾기 카드 표시(#316)', () => {
  beforeEach(() => {
    // 지난번에 본 공정 기억(#368)이 검사 사이에 넘어가지 않게 지운다.
    window.localStorage.clear();
    mockedGet.mockReset();
  });

  it('찾은 회사 줄에 고른 이유 글이 "추천 이유" 아래 보이고 "점수 전"이 보인다. "고른 이유"라는 말과 들어온 날짜 꼬리표는 없다(#987)', async () => {
    mockedGet.mockResolvedValueOnce(reply([found]));
    renderPage();
    const row = await screen.findByTestId('opportunity-card');
    const card = within(row);
    // 고른 이유 글은 그대로 보인다. 줄 이름만 "추천 이유" 하나로 합쳤다.
    const pick = card.getByTestId('card-pick-reason');
    expect(pick).toHaveTextContent(/^볼트·너트를 만들어 전기아연도금이 필요할 가능성이 높음$/);
    const labels = card.getAllByText('추천 이유');
    expect(labels).toHaveLength(1);
    expect(labels[0].parentElement).toContainElement(pick);
    expect(card.queryByText('고른 이유')).not.toBeInTheDocument();
    expect(row).not.toHaveTextContent('고른 이유');
    expect(card.getByTestId('card-score')).toHaveTextContent(candidateSearch.beforeScore);
    expect(card.getByTestId('card-score')).not.toHaveTextContent('--');
    // 들어온 날짜(11/20)는 거래처 후보 줄에 보이지 않는다.
    expect(card.queryByTestId('card-ingested-tag')).not.toBeInTheDocument();
    expect(row).not.toHaveTextContent('들어옴');
  });

  it.each([
    ['RUNNING', '평가 전 · 조사 중'],
    ['NO_SCORE_EVIDENCE', '평가 전 · 조사 중단'],
    ['NOT_FOUND', '평가 전 · 조사 중단'],
    ['READ_FAILED', '평가 전 · 조사 중단'],
    ['NOT_TRIED', '평가 전 · 홈페이지 조사 전 · 생산품 기준'], // #744
    ['LIMIT_SKIPPED', '평가 전 · 조사 중단'],
  ] as const)('조사 상태 %s면 카드에는 "%s"만 보인다(이유는 상세, #596)', async (state, text) => {
    mockedGet.mockResolvedValueOnce(reply([{ ...found, researchState: state }]));
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    expect(card.getByTestId('card-score')).toHaveTextContent(text);
    expect(card.getByTestId('card-research-state')).toHaveAttribute('data-research-state', state);
  });

  it('조사 상태가 없으면(점수가 났거나 옛 응답) "점수 전"만 보이고 꼬리표가 없다(#596)', async () => {
    mockedGet.mockResolvedValueOnce(reply([{ ...found, researchState: null }]));
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    expect(card.getByTestId('card-score')).toHaveTextContent(candidateSearch.beforeScore);
    expect(card.queryByTestId('card-research-state')).not.toBeInTheDocument();
  });

  it('들어온 시각을 모르면 날짜 꼬리표가 없고 고른 이유 글은 계속 보인다', async () => {
    mockedGet.mockResolvedValueOnce(reply([{ ...found, ingestedAt: null }]));
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    expect(card.queryByTestId('card-ingested-tag')).not.toBeInTheDocument();
    expect(card.getByTestId('card-pick-reason')).toBeInTheDocument();
  });

  // (바뀜 #987) 예전 기대: 거래처 후보 줄에도 날짜 꼬리표가 보인다. 지금: 그 꼬리표는 관심 기업 줄에만 있다.
  // "마지막 회차인지와 무관하게 보인다"(#516)는 뜻은 꼬리표가 남은 관심 기업 줄에서 그대로 확인한다.
  it('관심 기업 줄에도 들어온 날짜 꼬리표가 없다(#1010)', async () => {
    // (바뀜 #1010, PM 지적 2026-11-29) 예전 기대: 관심 기업 줄에서는 예전 회차에 들어온 회사도 날짜 꼬리표가
    // 보인다(#516). 지금: 거래처 후보 줄과 똑같이 날짜 꼬리표가 없다.
    mockedGet.mockResolvedValue(
      reply([{ ...found, isNewInLatestBatch: false, ingestedAt: '2026-11-09T02:19:00Z' }]),
    );
    renderPage('/opportunities?bookmarked=true');
    const row = await screen.findByTestId('opportunity-card');
    expect(row).toHaveAttribute('data-layout', 'bookmark');
    expect(within(row).queryByTestId('card-ingested-tag')).not.toBeInTheDocument();
    expect(row).not.toHaveTextContent('들어옴');
  });

  it.each([
    ['마지막 회차에 들어온 회사', true, '2026-11-20T01:00:00Z'],
    ['예전 회차에 들어온 회사', false, '2026-11-09T02:19:00Z'],
  ])(
    '거래처 후보 줄에는 %s도 날짜 꼬리표가 없다(#987)',
    async (_name, isNewInLatestBatch, ingestedAt) => {
      mockedGet.mockResolvedValueOnce(reply([{ ...found, isNewInLatestBatch, ingestedAt }]));
      renderPage();
      const row = await screen.findByTestId('opportunity-card');
      expect(row).toHaveAttribute('data-layout', 'table');
      expect(within(row).queryByTestId('card-ingested-tag')).not.toBeInTheDocument();
      expect(row).not.toHaveTextContent('들어옴');
    },
  );

  it('점수가 이미 있는 찾은 회사는 "점수 전" 대신 서버가 준 점수를 보인다(거래처 후보 줄은 숫자만, #981)', async () => {
    mockedGet.mockResolvedValueOnce(
      reply([{ ...found, scoreState: 'PENDING', scoreDisplay: '참고 50점 · 3/8', scoreS: 50 }]),
    );
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    // 거래처 후보 줄은 "참고"와 점수만 보이고("· 3/8"은 상세에서) 화면 낭독 문구는 전체를 읽는다.
    expect(card.getByTestId('card-score')).toHaveTextContent(/^참고 50점$/);
    expect(card.getByTestId('card-score')).toHaveAttribute(
      'aria-label',
      '참고 점수 50점, 8개 항목 중 3개 조사',
    );
    expect(card.getByTestId('card-score')).not.toHaveTextContent(candidateSearch.beforeScore);
    expect(card.getByTestId('card-pick-reason')).toBeInTheDocument();
  });

  it('사례 파일 회사(고른 이유 없음)는 점수가 없어도 지금처럼 "점수 --"이고 새 줄·꼬리표가 없다', async () => {
    mockedGet.mockResolvedValueOnce(
      reply([{ ...apjeong, scoreDisplay: '--', scoreState: 'NONE', scoreS: null }]),
    );
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    // 기존 목록 시험(점수 없음 카드)과 같은 모양이다: 글자 "점수 --", 낭독 "점수 산정 전".
    expect(card.getByTestId('card-score')).toHaveTextContent(/^점수 --$/);
    expect(card.getByTestId('card-score')).toHaveAttribute('aria-label', '점수 산정 전');
    expect(card.queryByText(candidateSearch.beforeScore)).not.toBeInTheDocument();
    expect(card.queryByText('고른 이유')).not.toBeInTheDocument();
    expect(card.queryByTestId('card-pick-reason')).not.toBeInTheDocument();
    expect(card.queryByTestId('card-ingested-tag')).not.toBeInTheDocument();
    // 이름표 "추천 이유" 아래에는 추천 근거 글 한 줄만 있다.
    expect(card.getAllByText('추천 이유')).toHaveLength(1);
    expect(card.getByTestId('card-reason')).toHaveTextContent(apjeong.reason);
  });

  it('추천 근거가 고른 이유와 같은 문장이면 고른 이유 한 줄만 보인다(#555)', async () => {
    mockedGet.mockResolvedValueOnce(
      reply([{ ...found, reason: ' 볼트·너트를 만들어 전기아연도금이 필요할 가능성이 높음 ' }]),
    );
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    expect(card.getByTestId('card-pick-reason')).toHaveTextContent(
      '볼트·너트를 만들어 전기아연도금이 필요할 가능성이 높음',
    );
    expect(card.queryByTestId('card-reason')).not.toBeInTheDocument();
    // #987: 줄 이름은 "추천 이유" 하나뿐이고 그 아래 글도 한 줄이다("추천 근거"라는 말은 줄에 없다).
    const labels = card.getAllByText('추천 이유');
    expect(labels).toHaveLength(1);
    expect((labels[0].parentElement as HTMLElement).children).toHaveLength(2);
    expect(card.queryByText(cardRows.reason)).not.toBeInTheDocument();
    expect(cardRows.reason).toBe('추천 근거');
  });

  it('조사 뒤 추천 근거가 고른 이유와 다르면 두 줄이 모두 보인다(#555)', async () => {
    mockedGet.mockResolvedValueOnce(
      reply([{ ...found, reason: '홈페이지에 "아연도금 볼트 월 30만 개 생산" 확인' }]),
    );
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    expect(card.getByTestId('card-pick-reason')).toBeInTheDocument();
    expect(card.getByTestId('card-reason')).toHaveTextContent('아연도금 볼트 월 30만 개 생산');
    // #987: 두 글은 이름표 "추천 이유" 하나 아래에 근거 → 고른 이유 순서로 한 줄씩 놓인다.
    const labels = card.getAllByText('추천 이유');
    expect(labels).toHaveLength(1);
    expect(Array.from((labels[0].parentElement as HTMLElement).children)).toEqual([
      labels[0],
      card.getByTestId('card-reason'),
      card.getByTestId('card-pick-reason'),
    ]);
  });

  it('고른 이유가 공백뿐이면 줄을 그리지 않고 점수 전도 아니다', async () => {
    mockedGet.mockResolvedValueOnce(reply([{ ...found, pickReason: '   ' }]));
    renderPage();
    const card = within(await screen.findByTestId('opportunity-card'));
    expect(card.queryByTestId('card-pick-reason')).not.toBeInTheDocument();
    expect(card.queryByText(candidateSearch.beforeScore)).not.toBeInTheDocument();
  });
});

describe('추천 목록 · 후보 수집 요약(#316)과 정렬 "최근 들어온 순"(#516)', () => {
  beforeEach(() => {
    // 지난번에 본 공정 기억(#368)이 검사 사이에 넘어가지 않게 지운다.
    window.localStorage.clear();
    mockedGet.mockReset();
  });

  it('가져오는 중이면 안내와 "훑어본 ○곳 · 고른 ○곳 · 조사 ○/○"를 보인다', async () => {
    mockedGet.mockResolvedValueOnce(reply([found], RUNNING));
    renderPage();
    const summary = await screen.findByTestId('ingest-summary');
    expect(summary).toHaveAttribute('data-status', 'RUNNING');
    expect(within(summary).getByTestId('ingest-running')).toHaveTextContent(
      candidateSearch.running,
    );
    expect(within(summary).getByTestId('ingest-counts')).toHaveTextContent(
      '· 검토한 공장 3,672곳 · 선정된 공장 12곳 · 조사 3/12',
    );
  });

  it('끝났으면 "지금 더하는 중" 없이 건수만 보이고, 이름이 비슷한 회사가 있으면 "확인 필요"를 더한다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValueOnce(
      reply([found], { ...RUNNING, status: 'DONE', researchDoneCount: 12, mergeCandidateCount: 2 }),
    );
    renderPage();
    await user.click(await screen.findByTestId('ingest-panel-toggle'));
    const summary = await screen.findByTestId('ingest-summary');
    expect(within(summary).queryByTestId('ingest-running')).not.toBeInTheDocument();
    expect(within(summary).getByTestId('ingest-counts')).toHaveTextContent(
      '· 검토한 공장 3,672곳 · 선정된 공장 12곳 · 조사 12/12 · 확인 필요 2곳',
    );
  });

  it('실패했으면 쉬운 말 안내만 보이고 건수는 보이지 않는다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValueOnce(reply([found], { ...RUNNING, status: 'FAILED' }));
    renderPage();
    await user.click(await screen.findByTestId('ingest-panel-toggle'));
    const summary = await screen.findByTestId('ingest-summary');
    expect(within(summary).getByTestId('ingest-failed')).toHaveTextContent(candidateSearch.failed);
    expect(within(summary).queryByTestId('ingest-counts')).not.toBeInTheDocument();
    expect(within(summary).queryByTestId('ingest-running')).not.toBeInTheDocument();
  });

  it('서버가 건수 칸을 안 주면 그 칸은 지어내지 않고 뺀다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValueOnce(reply([found], { batchId: 'b', status: 'DONE' }));
    renderPage();
    await user.click(await screen.findByTestId('ingest-panel-toggle'));
    const summary = await screen.findByTestId('ingest-summary');
    expect(within(summary).queryByTestId('ingest-counts')).not.toBeInTheDocument();
    expect(summary).not.toHaveTextContent('0곳');
  });

  it('고른 회사는 있는데 조사 건수를 모르면 "조사"는 빼고 나머지만 보인다', async () => {
    mockedGet.mockResolvedValueOnce(
      reply([found], { batchId: 'b', status: 'RUNNING', scannedCount: 100, pickedCount: 5 }),
    );
    renderPage();
    const counts = await screen.findByTestId('ingest-counts');
    expect(counts).toHaveTextContent('· 검토한 공장 100곳 · 선정된 공장 5곳');
    expect(counts).not.toHaveTextContent('조사');
  });

  it('한 번도 가져온 적이 없으면(latestIngest 없음) 요약이 보이지 않고, 정렬은 그래도 고를 수 있다', async () => {
    mockedGet.mockResolvedValueOnce(reply([apjeong]));
    renderPage();
    await screen.findByTestId('opportunity-card');
    expect(screen.queryByTestId('ingest-summary')).not.toBeInTheDocument();
    expect(screen.getByTestId('list-sort-recent')).toBeInTheDocument();
  });

  it('수집 요약 줄에 "이번 수집만 / 전체" 전환 단추가 더 이상 없다(#516)', async () => {
    mockedGet.mockResolvedValue(reply([found], RUNNING));
    renderPage();
    await screen.findByTestId('ingest-summary');
    expect(screen.queryByTestId('ingest-scope')).not.toBeInTheDocument();
    expect(screen.queryByText('이번 수집만')).not.toBeInTheDocument();
  });

  it('처음에는 "추천 순"이고 요청은 sort=contact(세 묶음 순, #610)이다. "최근 들어온 순"을 누르면 주소와 요청에 sort=recent가 들어가며 1쪽부터 다시 본다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply([found], RUNNING));
    renderPage();
    await screen.findByTestId('ingest-summary');
    expect(screen.getByTestId('list-sort-rank')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('list-sort-recent')).toHaveAttribute('aria-pressed', 'false');
    // 추천 순 요청은 세 묶음 순으로 달라고 한다(#610). 주소에는 sort를 남기지 않는다.
    expect(mockedGet.mock.calls[0][3]).toMatchObject({ sort: 'contact' });
    expect(screen.getByTestId('location')).not.toHaveTextContent('sort');
    expect(mockedGet.mock.calls[0][3]).not.toHaveProperty('batch');

    await user.click(screen.getByTestId('list-sort-recent'));
    await waitFor(() => expect(mockedGet.mock.calls.at(-1)?.[3]).toMatchObject({ sort: 'recent' }));
    expect(mockedGet.mock.calls.at(-1)?.[0]).toBe(1);
    expect(screen.getByTestId('location')).toHaveTextContent('sort=recent');
    expect(screen.getByTestId('list-sort-recent')).toHaveAttribute('aria-pressed', 'true');
  });

  it('주소에 sort=recent가 있으면 "최근 들어온 순"으로 열리고, "추천 순"을 누르면 주소에서 sort가 빠지고 요청은 sort=contact가 된다', async () => {
    const user = userEvent.setup();
    mockedGet.mockResolvedValue(reply([found], RUNNING));
    renderPage('/opportunities?sort=recent');
    await screen.findByTestId('ingest-summary');
    expect(mockedGet.mock.calls[0][3]).toMatchObject({ sort: 'recent' });
    expect(screen.getByTestId('list-sort-recent')).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByTestId('list-sort-rank'));
    await waitFor(() =>
      expect(mockedGet.mock.calls.at(-1)?.[3]).toMatchObject({ sort: 'contact' }),
    );
    expect(screen.getByTestId('location')).not.toHaveTextContent('sort');
  });

  it('sort가 recent가 아닌 다른 값이면 추천 순으로 읽고 그 값을 서버에 보내지 않는다', async () => {
    mockedGet.mockResolvedValue(reply([found], RUNNING));
    renderPage('/opportunities?sort=other');
    await screen.findByTestId('ingest-summary');
    expect(mockedGet.mock.calls[0][3]).toMatchObject({ sort: 'contact' });
    expect(screen.getByTestId('list-sort-rank')).toHaveAttribute('aria-pressed', 'true');
  });

  it('예전 주소의 batch=latest는 더 이상 읽지 않고 서버에도 보내지 않는다(#516)', async () => {
    mockedGet.mockResolvedValue(reply([found], RUNNING));
    renderPage('/opportunities?batch=latest');
    await screen.findByTestId('ingest-summary');
    for (const call of mockedGet.mock.calls) expect(call[3]).not.toHaveProperty('batch');
    // 목록은 그대로 그려진다. (바뀜 #987) 예전에는 여기서 날짜 꼬리표로 확인했는데, 거래처 후보 줄에는 이제 그 꼬리표가 없다.
    expect(screen.getByTestId('card-pick-reason')).toHaveTextContent(found.pickReason as string);
    expect(screen.queryByTestId('card-ingested-tag')).not.toBeInTheDocument();
  });

  it('공정별 묶음 보기에서 "최근 들어온 순"이면 묶음 요청마다 sort=recent가 들어간다', async () => {
    mockedGet.mockResolvedValue({
      data: [found],
      meta: {
        total: 1,
        processCounts: [
          { processCode: 'ZINC_PLATING', processName: '아연도금(전기아연도금)', count: 1 },
          { processCode: 'ANODIZING', processName: '아노다이징', count: 1 },
        ],
      },
    });
    renderPage('/opportunities?sort=recent');
    await waitFor(() =>
      expect(
        mockedGet.mock.calls.filter((call) => call[3]?.process === 'ANODIZING').length,
      ).toBeGreaterThan(0),
    );
    for (const call of mockedGet.mock.calls) expect(call[3]).toMatchObject({ sort: 'recent' });
  });

  it('요약 줄은 읽어 주는 영역(role=status)이라 진행이 바뀌면 낭독된다', async () => {
    mockedGet.mockResolvedValueOnce(reply([found], RUNNING));
    renderPage();
    const summary = await screen.findByTestId('ingest-summary');
    expect(within(summary).getByRole('status')).toHaveTextContent(candidateSearch.summaryTitle);
  });
});
