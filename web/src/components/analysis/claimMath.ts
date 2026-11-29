// 영업 분석 › "클레임이 있었던 거래처"(#1002)의 계산만 모은 곳(그리기는 ClaimList.tsx).
// 상대 반응 카드가 이미 읽은 응답의 접촉 줄(contacts)에서 걸린 부분이 클레임인 접촉만 골라 회사별로 묶는다.
// 서버가 센 건수를 바꾸지 않는다: 고르는 조건은 카드가 "걸린 부분 › 클레임" 조각을 눌렀을 때와 같은 함수(contactsOfSlice)다.
import type { ReactionContact } from '../../api/salesAnalysis';
import { CLAIM_ANSWER } from '../../labels/ko';
import { contactsOfSlice } from './reactionMath';

export interface ClaimCompany {
  oppId: string;
  /** 회사 이름(가장 최근 클레임 접촉 줄의 이름). */
  name: string;
  /** 이 회사의 클레임 접촉. 최근 날짜부터. */
  contacts: ReactionContact[];
  industries: string[];
  processCodes: string[];
}

/**
 * 걸린 부분이 클레임인 접촉만 고른다. 서버는 걸린 부분을 부정적인 접촉에서만 세므로(계약),
 * 이 건수는 전체 묶음의 "걸린 부분 › 클레임" 건수와 같다.
 */
export function claimContacts(contacts: ReactionContact[]): ReactionContact[] {
  return contactsOfSlice(contacts, 'bad', [CLAIM_ANSWER.answerId]);
}

/**
 * 클레임 접촉을 회사별로 묶는다. 가장 최근 클레임이 최근인 회사부터,
 * 같은 날이면 서버가 준 순서(회사 이름순) 그대로다. 회사 안에서도 최근 날짜부터.
 */
export function claimCompanies(contacts: ReactionContact[]): ClaimCompany[] {
  const byCompany = new Map<string, ReactionContact[]>();
  for (const contact of claimContacts(contacts)) {
    const found = byCompany.get(contact.oppId);
    if (found) found.push(contact);
    else byCompany.set(contact.oppId, [contact]);
  }
  // 날짜는 "YYYY-MM-DD"라 글자 비교가 날짜 비교다. 정렬은 같은 값의 순서를 지킨다.
  const recentFirst = (a: ReactionContact, b: ReactionContact) => b.day.localeCompare(a.day);
  return [...byCompany.entries()]
    .map(([oppId, found]) => {
      const sorted = [...found].sort(recentFirst);
      const latest = sorted[0];
      return {
        oppId,
        name: latest.name,
        contacts: sorted,
        industries: latest.industries,
        processCodes: latest.processCodes,
      };
    })
    .sort((a, b) => recentFirst(a.contacts[0], b.contacts[0]));
}
