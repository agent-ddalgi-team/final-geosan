// #1003(PM 결정 2026-11-29): 관심 기업 줄을 거래처 후보 줄과 같은 모양으로 맞춘다.
// 같은 자리: 사실 정보(품목 · 산업 · 지역)는 기업 칸, 설명과 꼬리표는 가운데 칸(꼬리표는 맨 아래), 숫자 · 관심 · 의견은 오른쪽 칸(의견은 맨 아래).
// 관심 기업 줄에만 있는 것(점수의 "· 5/8" · "거래 확인 전" · 접촉 요약 · 다음 일정 · 영업 단계 · 거리 · 들어온 날짜 · [자세히 보기])은 그대로 남는다.
// 서버 호출은 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다. 회사 값은 가상이다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import OpportunityCard from '../OpportunityCard';
import { getOpportunityDetail, postOpinion, putBookmark } from '../../../api/client';
import type { OpportunityCard as CardData, OpportunityDetail } from '../../../api/types';
import { FrameContext } from '../../frame/FrameContext';
import { listTable } from '../../../labels/ko';
import { opinionNudge } from '../../../theme/tokens';
import detailFixture from '../../../test/fixtures/opportunity-detail-apjeong.json';
import listFixture from '../../../test/fixtures/opportunities-apjeong.json';

vi.mock('../../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../api/client')>()),
  getOpportunityDetail: vi.fn(),
  postOpinion: vi.fn(),
  putBookmark: vi.fn(),
}));

const mockedDetail = vi.mocked(getOpportunityDetail);
const mockedOpinion = vi.mocked(postOpinion);
const mockedPut = vi.mocked(putBookmark);
const apjeong = listFixture.data[0] as unknown as CardData;
const detail = detailFixture.data as unknown as OpportunityDetail;

/** 관심(★)을 켠 기록. */
const bookmarkOn = {
  version: 1,
  updatedBy: 'park-lee',
  updatedAt: '2026-11-06T01:00:00Z',
  active: true,
};

/** 관심에 담고 접촉 중인 가상 회사: 관심 기업 줄에만 있는 것이 모두 나오도록 값을 채운다. */
const company: Partial<CardData> = {
  rank: 3,
  title: '가상정밀 · 차량용 클립 아연도금',
  region: '아산시',
  distanceKm: 8.2,
  industries: ['자동차 부품', '방위산업'],
  confirmedProcessCodes: ['ZINC_PLATING'],
  proposedProcessCount: 0,
  bucket: 'EVIDENCE_READY',
  bucketBasis: 'EVIDENCE_ENOUGH',
  fitLevel: 'HIGH',
  // 거래 관계 확인을 기다리는 점수(서버는 분류가 필수조건 확인 대기일 때만 이 상태를 준다).
  classificationCode: 'FILTER_PENDING',
  scoreState: 'PENDING',
  scoreDisplay: '50점 · 3/8',
  relationStatus: 'UNCONFIRMED',
  isVirtual: true,
  ingestedAt: '2026-11-24T01:00:00Z',
  reason: '차량용 클립을 만들고 프레스 라인을 늘렸다 (가상 홈페이지)',
  salesStep: null,
  checkPoints: [],
  checkKinds: [],
  contactByMethod: { call: 2, email: 1, visit: 0 },
  lastContactAt: '2026-11-25',
  records: {
    opinion: null,
    bookmark: bookmarkOn,
    outcome: {
      version: 1,
      updatedBy: 'park-lee',
      updatedAt: '2026-11-20T01:00:00Z',
      status: 'IN_PROGRESS',
      nextScheduleAt: '2026-12-01',
      nextScheduleNote: '전화',
    },
  },
};

/** 관심에 담았지만 의견도 영업 단계도 아직 없는 가상 회사("의견 전"). */
const noOpinionYet: Partial<CardData> = {
  ...company,
  records: { opinion: null, bookmark: bookmarkOn, outcome: null },
};

function renderRow(
  changes: Partial<CardData>,
  layout: 'table' | 'bookmark',
  options: { showRank?: boolean; onOpinionSaved?: () => void } = {},
) {
  const view = render(
    <MemoryRouter>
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
        <OpportunityCard
          card={{ ...apjeong, ...changes }}
          processNames={{ ZINC_PLATING: '전기아연도금' }}
          layout={layout}
          showRank={options.showRank ?? false}
          onOpinionSaved={options.onOpinionSaved}
        />
      </FrameContext.Provider>
    </MemoryRouter>,
  );
  const row = screen.getByTestId('opportunity-card');
  return { ...view, row, cells: Array.from(row.children) as HTMLElement[] };
}

/** 기업 칸의 이름표 줄들(이름표 글은 CSS가 data-label로 그린다)을 [이름표, 글]로 읽는다. */
const factsOf = (cell: HTMLElement) =>
  Array.from(cell.querySelectorAll<HTMLElement>('.cand-row__fact')).map((fact) => [
    fact.getAttribute('data-label'),
    fact.textContent,
  ]);

/** 앞 요소가 뒤 요소보다 문서에서 먼저 나오는지. */
const comesBefore = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('관심 기업 줄은 거래처 후보 줄과 같은 모양이다 (#1003)', () => {
  beforeEach(() => {
    // 오늘을 2026-11-27(한국 시각)로 고정한다. 다음 일정이 지났는지는 한국 날짜로 가른다.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-27T03:00:00Z'));
    mockedDetail.mockReset();
    mockedOpinion.mockReset();
    mockedPut.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('기업 칸의 이름표 줄', () => {
    it('Given 품목 · 산업 · 지역이 있는 회사 When 관심 기업 줄 Then 회사 이름(상세 링크) 아래에 "품목"·"산업"·"지역" 이름표 줄이 이 순서로 있다', () => {
      const { cells } = renderRow(company, 'bookmark');
      const link = within(cells[0]).getByTestId('card-title-link');
      expect(link.textContent).toBe('가상정밀');
      expect(link).toHaveAttribute('href', `/opportunities/${encodeURIComponent(apjeong.oppId)}`);
      expect(factsOf(cells[0])).toEqual([
        [listTable.facts.item, '차량용 클립 아연도금'],
        [listTable.facts.industry, '자동차 부품 · 방위산업'],
        [listTable.facts.region, '아산시'],
      ]);
      expect(Object.values(listTable.facts)).toEqual(['품목', '산업', '지역']);
      // 이름표는 화면 글자가 아니라 data-label이라 제목 글은 서버가 준 "회사 · 품목" 그대로다.
      expect(within(cells[0]).getByTestId('card-title').textContent).toBe(
        '가상정밀 · 차량용 클립 아연도금',
      );
      const facts = Array.from(cells[0].querySelectorAll('.cand-row__fact'));
      expect(comesBefore(link, facts[0])).toBe(true);
      expect(comesBefore(facts[0], facts[1])).toBe(true);
      expect(comesBefore(facts[1], facts[2])).toBe(true);
    });

    it('Given 산업이 비어 있고 주소가 없는 회사 When 관심 기업 줄 Then "산업 미확정"·"지역 미확인"을 이름표 옆에 보인다', () => {
      const { cells } = renderRow(
        { ...company, industries: [], region: null, distanceKm: null },
        'bookmark',
      );
      expect(factsOf(cells[0])).toEqual([
        ['품목', '차량용 클립 아연도금'],
        ['산업', '산업 미확정'],
        ['지역', '지역 미확인'],
      ]);
    });

    it('Given 품목이 없는 제목 When 관심 기업 줄 Then 품목 줄 없이 산업 · 지역 줄만 있다', () => {
      const { cells } = renderRow({ ...company, title: '가상정밀' }, 'bookmark');
      expect(factsOf(cells[0])).toEqual([
        ['산업', '자동차 부품 · 방위산업'],
        ['지역', '아산시'],
      ]);
      expect(within(cells[0]).queryByTestId('card-title-item')).not.toBeInTheDocument();
    });

    it('Given 산업 · 지역 칸이 없는 옛 응답 When 관심 기업 줄 Then 그 줄을 그리지 않는다(값을 지어내지 않는다)', () => {
      const { cells } = renderRow({ title: '가상정밀 · 차량용 클립 아연도금' }, 'bookmark');
      expect(factsOf(cells[0])).toEqual([['품목', '차량용 클립 아연도금']]);
      expect(within(cells[0]).queryByTestId('card-region')).not.toBeInTheDocument();
      expect(within(cells[0]).queryByTestId('card-industry-tag')).not.toBeInTheDocument();
    });

    it.each([
      ['값이 모두 있는 회사', company],
      ['산업이 비고 주소가 없는 회사', { ...company, industries: [], region: null }],
      ['품목이 없는 회사', { ...company, title: '가상정밀' }],
    ])(
      'Given %s When 같은 자료를 거래처 후보 줄과 관심 기업 줄로 그림 Then 기업 칸의 글과 이름표가 똑같다',
      (_name, changes) => {
        // 관심 기업 화면은 순위 번호를 보이지 않으므로, 거래처 후보 줄도 번호 없이 그려 견준다.
        const table = renderRow(changes, 'table');
        const tableCell = table.cells[0];
        const tableText = tableCell.textContent;
        const tableFacts = factsOf(tableCell);
        const tableHtml = tableCell.innerHTML;
        table.unmount();
        const bookmark = renderRow(changes, 'bookmark');
        expect(bookmark.cells[0].textContent).toBe(tableText);
        expect(factsOf(bookmark.cells[0])).toEqual(tableFacts);
        // 같은 부품 · 같은 CSS 이름으로 그린다(칸 안의 요소가 글자 하나까지 같다).
        expect(bookmark.cells[0].innerHTML).toBe(tableHtml);
      },
    );
  });

  describe('가운데 칸 "추천 이유"', () => {
    it('Given 근거 글과 고른 이유 글이 다른 회사 When 관심 기업 줄 Then "추천 이유" 이름표가 한 번만 있고 그 아래 근거 → 고른 이유 순서로 한 줄씩 놓인다', () => {
      const { row, cells } = renderRow(
        { ...company, pickReason: '차량용 클립을 생산하고 원자재가 강재' },
        'bookmark',
      );
      const labels = within(row).getAllByText(listTable.reasonLabel);
      expect(listTable.reasonLabel).toBe('추천 이유');
      expect(labels).toHaveLength(1);
      expect(cells[1]).toContainElement(labels[0]);
      // 좁은 화면 · 낭독용 숨은 이름표가 아니라 늘 보이는 한 줄이다.
      expect(labels[0]).not.toHaveClass('cand-row__label');
      const reason = within(cells[1]).getByTestId('card-reason');
      const pick = within(cells[1]).getByTestId('card-pick-reason');
      expect(Array.from((labels[0].parentElement as HTMLElement).children)).toEqual([
        labels[0],
        reason,
        pick,
      ]);
      expect(reason.textContent).toBe('차량용 클립을 만들고 프레스 라인을 늘렸다 (가상 홈페이지)');
      expect(pick.textContent).toBe('차량용 클립을 생산하고 원자재가 강재');
      expect(row).not.toHaveTextContent('추천 근거');
      expect(row).not.toHaveTextContent('고른 이유');
    });

    it('Given 근거 글과 고른 이유 글이 같은 회사 When 관심 기업 줄 Then 이름표 아래 글은 한 줄뿐이다', () => {
      const { row, cells } = renderRow(
        { ...company, pickReason: ` ${company.reason} ` },
        'bookmark',
      );
      expect(within(row).getAllByText('추천 이유')).toHaveLength(1);
      expect(within(cells[1]).queryByTestId('card-reason')).not.toBeInTheDocument();
      expect(within(cells[1]).getByTestId('card-pick-reason')).toHaveTextContent(
        company.reason as string,
      );
    });

    it('Given 같은 자료 When 두 모양으로 그림 Then 추천 이유 · 검토사항 줄의 글과 "검토사항" 이름표 모양이 같다', () => {
      const changes: Partial<CardData> = {
        ...company,
        checkPoints: ['소재 확인 전'],
        checkKinds: ['MATERIAL'],
      };
      const read = (cell: HTMLElement) => ({
        reason: within(cell).getByTestId('card-reason').textContent,
        blocker: within(cell).getByTestId('card-blocker').textContent,
        blockerLabelClass: within(cell).getByText('검토사항').className,
        lines: (cell.firstElementChild as HTMLElement).innerHTML,
      });
      const table = renderRow(changes, 'table');
      const tableRead = read(table.cells[1]);
      table.unmount();
      const bookmark = renderRow(changes, 'bookmark');
      expect(read(bookmark.cells[1])).toEqual(tableRead);
      expect(tableRead.blocker).toBe('확인할 것: 소재');
      expect(tableRead.blockerLabelClass).toBe('cand-row__label');
    });
  });

  describe('줄 맨 아래에 맞춘 것', () => {
    it('Given 꼬리표가 있는 회사 When 관심 기업 줄 Then 꼬리표 묶음은 가운데 칸 맨 아래, 의견 고르기는 오른쪽 칸 맨 아래(cand-row__bottom)에 있다', () => {
      const { cells } = renderRow(company, 'bookmark');
      const [companyCell, reason, actions] = cells;
      const tagBottom = reason.querySelector(':scope > .cand-row__bottom') as HTMLElement;
      const tags = within(reason).getByRole('group', { name: listTable.tagsLabel });
      expect(tagBottom).toContainElement(tags);
      expect(reason.lastElementChild).toBe(tagBottom);
      // 추천 이유 · 검토사항은 꼬리표보다 위, 맨 아래 묶음 밖에 있다.
      const reasonText = within(reason).getByTestId('card-reason');
      expect(tagBottom).not.toContainElement(reasonText);
      expect(tagBottom).not.toContainElement(within(reason).getByTestId('card-blocker'));
      expect(comesBefore(reasonText, tagBottom)).toBe(true);

      const opinionBottom = actions.querySelector(':scope > .cand-row__bottom') as HTMLElement;
      expect(opinionBottom).toHaveClass('cand-row__actions-main');
      expect(opinionBottom).toContainElement(within(actions).getByTestId('opinion-select'));
      expect(actions.lastElementChild).toBe(opinionBottom);
      // 점수 · 관심 별은 의견보다 위, 맨 아래 묶음 밖에 있다. (바뀜 #1010) 예전에는 접촉 요약 칸도 여기서 봤는데,
      // 지금 그 칸은 의견이 "영업 대상"인 줄에만 있다(아래 #1010 묶음에서 본다).
      for (const testId of ['card-score', 'bookmark-button']) {
        const element = within(actions).getByTestId(testId);
        expect(opinionBottom).not.toContainElement(element);
        expect(comesBefore(element, opinionBottom)).toBe(true);
      }
      // 맨 아래에 맞추는 묶음은 이 둘뿐이고, 기업 칸에는 꼬리표가 없다.
      expect(companyCell.querySelector('.cand-row__bottom')).toBeNull();
      expect(within(companyCell).queryByRole('group', { name: listTable.tagsLabel })).toBeNull();
    });

    it('Given 꼬리표가 하나도 없는 회사 When 관심 기업 줄 Then 가운데 칸에 빈 묶음을 그리지 않고 의견 고르기는 그대로 맨 아래다', () => {
      const { cells } = renderRow(
        {
          ...company,
          confirmedProcessCodes: [],
          isVirtual: false,
          datasetKind: 'COMPANY_CONFIRMED',
          ingestedAt: null,
          distanceKm: null,
          records: { opinion: null, bookmark: bookmarkOn, outcome: null },
        },
        'bookmark',
      );
      expect(cells[1].querySelector('.cand-row__bottom')).toBeNull();
      expect(within(cells[1]).queryByRole('group', { name: listTable.tagsLabel })).toBeNull();
      expect(cells[2].querySelector(':scope > .cand-row__bottom')).toContainElement(
        within(cells[2]).getByTestId('opinion-select'),
      );
    });
  });

  describe('관심 기업 줄에만 있는 것은 진행 중(의견 영업 대상)일 때의 "진행 중" · 단계 칸 · 접촉 요약 · 다음 일정뿐이다 (#1010)', () => {
    const worthCompany: Partial<CardData> = {
      ...company,
      records: {
        ...company.records,
        opinion: {
          version: 1,
          updatedBy: 'park-lee',
          updatedAt: '2026-11-20T01:00:00Z',
          opinion: 'WORTH_REVIEW',
        },
      } as CardData['records'],
    };

    it('Given 접촉 중이고 다음 일정이 있는 회사 When 관심 기업 줄 Then 점수 아래 작은 영업 단계 · 접촉 요약 · 다음 일정이 보이고, 거리 · "거래 확인 전" · 들어온 날짜 · "· 3/8" · [자세히 보기]는 없다', () => {
      // (바뀜 #1010, PM 지적 2026-11-29) 예전 기대(#1003): 관심 기업 줄에는 거리 · "거래 확인 전" · 들어온 날짜 ·
      // 점수의 "· 3/8" · [자세히 보기]와 가운데 꼬리표 묶음의 영업 단계가 보인다.
      // 지금: 거래처 후보 줄과 똑같이 그것들이 없고, 영업 단계만 오른쪽 칸 점수 아래 작은 한 줄로 보인다.
      const { row, cells } = renderRow(worthCompany, 'bookmark');
      const [companyCell, reason, actions] = cells;
      const scoreLine = actions.querySelector('.cand-row__score-line') as HTMLElement;
      // 회사 이름 옆 보라 "진행 중". 오른쪽 칸 첫 줄: 적합도 · 점수 대신 단계 칸 · 관심 별. "거래 확인 전"도 없다.
      expect(within(companyCell).getByTestId('card-progress-tag')).toHaveTextContent(/^진행 중$/);
      expect(within(scoreLine).queryByTestId('card-fit-level')).not.toBeInTheDocument();
      expect(within(scoreLine).queryByTestId('card-score')).not.toBeInTheDocument();
      expect(within(scoreLine).queryByTestId('card-score-pending-tag')).not.toBeInTheDocument();
      const steps = within(scoreLine).getByTestId('card-stage-steps');
      expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('접촉');
      expect(within(scoreLine).getByTestId('bookmark-button')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      // 단계 칸 아래: 접촉 요약 · 다음 일정(바탕 없음, #1028) → 의견 고르기. 세부 단계가 없는 회사라 세부 줄은 없다.
      const stage = steps;
      expect(within(actions).queryByTestId('card-sub-step')).not.toBeInTheDocument();
      const box = within(actions).getByRole('group', { name: listTable.contactBoxLabel });
      expect(box).toHaveAttribute('data-testid', 'card-contact-box');
      // (바뀜 #1028, PM 결정 2026-11-30 캔버스 "4-수정안 4" A안) 예전 기대(#976): 연보라 바탕 칸.
      // 이제 바탕 없이 글만 오른쪽에 둔다.
      expect(box.style.background).toBe('');
      expect(within(box).getByTestId('card-contact-summary')).toHaveTextContent(
        /^접촉 3회 \(전화 2 · 메일 1\) · 마지막 접촉 11\/25$/,
      );
      expect(within(box).getByTestId('card-next-schedule')).toHaveTextContent(
        /^다음 일정 12\/1 · 전화$/,
      );
      expect(comesBefore(stage, box)).toBe(true);
      expect(comesBefore(box, within(actions).getByTestId('opinion-select'))).toBe(true);
      // 가운데 칸에는 영업 단계 · 들어온 날짜 · 거리 꼬리표가 없다.
      expect(within(reason).queryByTestId('card-stage-tag')).not.toBeInTheDocument();
      for (const testId of ['card-ingested-tag', 'card-distance-tag', 'card-view-detail-link']) {
        expect(within(row).queryByTestId(testId)).not.toBeInTheDocument();
      }
      expect(within(row).queryByText(/자세히 보기/)).not.toBeInTheDocument();
      expect(row).toHaveAttribute('data-layout', 'bookmark');
    });

    it('Given 같은 회사 When 거래처 후보 줄 Then 접촉 요약 · 다음 일정 · 거리 · "거래 확인 전" · 들어온 날짜 · "· 3/8" · [자세히 보기]는 보이지 않는다(#987 그대로)', () => {
      const { row } = renderRow(company, 'table');
      for (const testId of [
        'card-contact-box',
        'card-next-schedule',
        'card-distance-tag',
        'card-score-pending-tag',
        'card-ingested-tag',
        'card-view-detail-link',
      ]) {
        expect(within(row).queryByTestId(testId)).not.toBeInTheDocument();
      }
      expect(within(row).getByTestId('card-score')).toHaveTextContent(/^50점$/);
      // 거래처 후보 줄의 영업 단계는 전처럼 가운데 꼬리표다(작은 한 줄은 관심 기업 줄에만, #1010).
      expect(within(row).getByTestId('card-stage-tag')).toHaveTextContent(/^접촉$/);
      expect(within(row).queryByTestId('card-stage-line')).not.toBeInTheDocument();
    });

    it('Given 지난 일정이 있는 회사 When 관심 기업 줄 Then "지난 일정 11/10"이 굵은 주의 글자로 보인다(색만으로 알리지 않는다)', () => {
      const { cells } = renderRow(
        {
          ...company,
          records: {
            ...company.records,
            // #1010: 연보라 칸은 진행 중(의견 영업 대상)인 줄에만 있다.
            opinion: {
              version: 1,
              updatedBy: 'park-lee',
              updatedAt: '2026-11-20T01:00:00Z',
              opinion: 'WORTH_REVIEW',
            },
            outcome: {
              version: 1,
              updatedBy: 'park-lee',
              updatedAt: '2026-11-20T01:00:00Z',
              status: 'IN_PROGRESS',
              nextScheduleAt: '2026-11-10',
              nextScheduleNote: '견적',
            },
          } as CardData['records'],
        },
        'bookmark',
      );
      const line = within(cells[2]).getByTestId('card-next-schedule');
      expect(line).toHaveTextContent(/^지난 일정 11\/10$/);
      expect(line).toHaveAttribute('data-overdue', 'true');
      expect(line).toHaveStyle({ fontWeight: 600 });
    });
  });

  describe('의견 고르기와 관심 끄기', () => {
    it('Given 관심에 담고 의견도 영업 단계도 없는 회사 When 관심 기업 줄 Then 의견 고르기 칸이 주황으로 띄워지고 "의견을 골라 주세요"가 글로도 보인다', () => {
      const { cells } = renderRow(noOpinionYet, 'bookmark');
      const bottom = cells[2].querySelector(':scope > .cand-row__bottom') as HTMLElement;
      const select = within(bottom).getByTestId('opinion-select');
      const nudge = within(bottom).getByTestId('opinion-nudge');
      expect(nudge).toHaveTextContent(/^검토 의견을 선택해 주세요\.$/);
      expect(select).toHaveAttribute('data-nudge', 'true');
      expect(select).toHaveAttribute('aria-describedby', nudge.id);
      expect(select).toHaveStyle({ background: opinionNudge.bg });
    });

    it('Given 의견 전인 회사 When 줄에서 의견을 고름 Then 그 의견을 저장하고 알림이 사라지며 화면이 "의견 전" 수를 다시 읽게 알린다', async () => {
      const user = userEvent.setup();
      const onOpinionSaved = vi.fn();
      mockedOpinion.mockResolvedValueOnce({
        data: {
          version: 1,
          updatedBy: 'park-lee',
          updatedAt: '2026-11-27T03:00:00Z',
          opinion: 'NEED_CHECK',
        },
        meta: {},
      });
      mockedDetail.mockResolvedValueOnce({
        data: { ...detail, records: { ...detail.records, bookmark: bookmarkOn } },
        meta: {},
      });
      const { row } = renderRow(noOpinionYet, 'bookmark', { onOpinionSaved });
      await user.selectOptions(within(row).getByTestId('opinion-select'), 'NEED_CHECK');
      await waitFor(() => expect(onOpinionSaved).toHaveBeenCalledTimes(1));
      expect(mockedOpinion).toHaveBeenCalledWith(
        apjeong.oppId,
        { opinion: 'NEED_CHECK', evalId: apjeong.evalId, expectedVersion: null },
        'park-lee',
      );
      expect(within(row).getByTestId('opinion-select')).toHaveValue('NEED_CHECK');
      expect(within(row).queryByTestId('opinion-nudge')).not.toBeInTheDocument();
      expect(within(row).getByTestId('opinion-select')).not.toHaveAttribute('data-nudge');
    });

    it('Given 관심에 담은 회사 When 줄의 관심 별을 누름 Then 관심을 끄는 요청을 보내고 별이 꺼진 모양이 된다', async () => {
      const user = userEvent.setup();
      mockedPut.mockResolvedValueOnce({
        data: { ...bookmarkOn, version: 2, active: false },
        meta: {},
      });
      const { cells } = renderRow(company, 'bookmark');
      // 관심 별은 오른쪽 칸 첫 줄(점수 옆)에 있다.
      const scoreLine = cells[2].querySelector('.cand-row__score-line') as HTMLElement;
      const star = within(scoreLine).getByRole('button', { name: '관심 기업', pressed: true });
      await user.click(star);
      expect(mockedPut).toHaveBeenCalledWith(
        apjeong.oppId,
        { active: false, expectedVersion: 1 },
        'park-lee',
      );
      await waitFor(() =>
        expect(within(scoreLine).getByTestId('bookmark-button')).toHaveAttribute(
          'aria-pressed',
          'false',
        ),
      );
      expect(within(scoreLine).getByRole('button', { name: '관심', pressed: false })).toBe(
        within(scoreLine).getByTestId('bookmark-button'),
      );
    });
  });
});
