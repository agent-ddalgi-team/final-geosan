// "클레임이 있었던 거래처"(#1002) 시험에 쓰는 가상 반응 응답. 회사 이름·숫자 모두 가상이고 사람 이름·연락처는 없다.
// 서버가 주는 모양 그대로 손으로 적었다: 전체 묶음의 건수(total)와 접촉 줄(contacts)이 서로 맞는다
// (반응 7건: 긍정적 1 · 보통 1 · 부정적 5, 걸린 부분은 클레임 4 · 가격 1). 접촉 줄은 최근 날짜 순이다.
// 클레임 4건은 3곳에서 나왔다: R테크 2건(11/26 메일 · 11/12 통화), S전자 1건(11/21 통화), T기계 1건(11/3 대면).
import type { ReactionContact, SalesReactions } from '../api/salesAnalysis';

function contact(
  overrides: Partial<ReactionContact> & { oppId: string; name: string; day: string },
) {
  return {
    method: 'CALL',
    reaction: 'NEGATIVE',
    good: null,
    bad: null,
    industries: [],
    processCodes: [],
    ...overrides,
  } as ReactionContact;
}

const R = { oppId: 'opp-r', name: 'R테크(가상)', industries: ['자동차 부품'] };
const R_PROCESS = { processCodes: ['NICKEL_PLATING'] };

export const CLAIM_SAMPLE: SalesReactions = {
  asOf: '2026-11-29T09:00:00+09:00',
  basis: { minSampleForRatio: 10, contactCount: 9, answeredCount: 7 },
  total: {
    answeredCount: 7,
    positive: 1,
    neutral: 1,
    negative: 5,
    good: [{ answerId: 'QUALITY_CERT', count: 1 }],
    bad: [
      { answerId: 'CLAIM', count: 4 },
      { answerId: 'PRICE', count: 1 },
    ],
  },
  byIndustry: [
    {
      industry: '자동차 부품',
      answeredCount: 4,
      positive: 0,
      neutral: 1,
      negative: 3,
      good: [],
      bad: [
        { answerId: 'CLAIM', count: 2 },
        { answerId: 'PRICE', count: 1 },
      ],
    },
    {
      industry: '전기·전자',
      answeredCount: 2,
      positive: 1,
      neutral: 0,
      negative: 1,
      good: [{ answerId: 'QUALITY_CERT', count: 1 }],
      bad: [{ answerId: 'CLAIM', count: 1 }],
    },
    {
      industry: '산업 확인 전',
      answeredCount: 1,
      positive: 0,
      neutral: 0,
      negative: 1,
      good: [],
      bad: [{ answerId: 'CLAIM', count: 1 }],
    },
  ],
  byProcess: [
    {
      processCode: 'ZINC_PLATING',
      processName: '아연도금(전기아연도금)',
      answeredCount: 3,
      positive: 1,
      neutral: 0,
      negative: 2,
      good: [{ answerId: 'QUALITY_CERT', count: 1 }],
      bad: [
        { answerId: 'CLAIM', count: 1 },
        { answerId: 'PRICE', count: 1 },
      ],
    },
    {
      processCode: 'NICKEL_PLATING',
      processName: '니켈도금',
      answeredCount: 5,
      positive: 1,
      neutral: 1,
      negative: 3,
      good: [{ answerId: 'QUALITY_CERT', count: 1 }],
      bad: [{ answerId: 'CLAIM', count: 3 }],
    },
    {
      processCode: null,
      processName: '공정 확인 전',
      answeredCount: 1,
      positive: 0,
      neutral: 0,
      negative: 1,
      good: [],
      bad: [{ answerId: 'CLAIM', count: 1 }],
    },
  ],
  contacts: [
    contact({ ...R, ...R_PROCESS, day: '2026-11-26', method: 'EMAIL', bad: 'CLAIM' }),
    contact({
      oppId: 'opp-m',
      name: 'M정밀(가상)',
      day: '2026-11-24',
      method: 'VISIT',
      bad: 'PRICE',
      industries: ['자동차 부품'],
      processCodes: ['ZINC_PLATING'],
    }),
    contact({
      oppId: 'opp-s',
      name: 'S전자(가상)',
      day: '2026-11-21',
      bad: 'CLAIM',
      industries: ['전기·전자'],
      processCodes: ['ZINC_PLATING', 'NICKEL_PLATING'],
    }),
    contact({ ...R, ...R_PROCESS, day: '2026-11-12', bad: 'CLAIM' }),
    contact({
      oppId: 'opp-s',
      name: 'S전자(가상)',
      day: '2026-11-10',
      method: 'VISIT',
      reaction: 'POSITIVE',
      good: 'QUALITY_CERT',
      industries: ['전기·전자'],
      processCodes: ['ZINC_PLATING', 'NICKEL_PLATING'],
    }),
    contact({ ...R, ...R_PROCESS, day: '2026-11-05', reaction: 'NEUTRAL' }),
    // 산업·공정이 아직 없는 회사.
    contact({
      oppId: 'opp-t',
      name: 'T기계(가상)',
      day: '2026-11-03',
      method: 'VISIT',
      bad: 'CLAIM',
    }),
  ],
};

/** 클레임 접촉이 하나씩 있는 회사 count곳(최근 날짜 순). [더 보기] 시험에 쓴다. 전체 묶음 건수도 맞춘다. */
export function claimSampleOfCompanies(count: number): SalesReactions {
  const contacts = Array.from({ length: count }, (_, index) =>
    contact({
      oppId: `opp-c${index + 1}`,
      name: `거래처${index + 1}(가상)`,
      day: `2026-11-${String(28 - index).padStart(2, '0')}`,
      bad: 'CLAIM',
    }),
  );
  const group = {
    answeredCount: count,
    positive: 0,
    neutral: 0,
    negative: count,
    good: [],
    bad: [{ answerId: 'CLAIM', count }],
  };
  return {
    asOf: CLAIM_SAMPLE.asOf,
    basis: { minSampleForRatio: 10, contactCount: count, answeredCount: count },
    total: group,
    byIndustry: [{ industry: '산업 확인 전', ...group }],
    byProcess: [{ processCode: null, processName: '공정 확인 전', ...group }],
    contacts,
  };
}
