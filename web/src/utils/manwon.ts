// 만 원 단위 금액을 읽기 쉬운 글로(#1025 예상 거래 금액 · 영업 실적 숫자).
// 1억보다 작으면 "8,000만", 1억부터는 "6.5억" · "1.26억"(소수 둘째 자리까지, 끝의 0은 뗀다).
// 재무 칸의 formatKrwShort(원 단위 공시 금액)과 같은 말(억 · 만)을 쓴다.
import { detailFinance } from '../labels/ko';

const EOK_IN_MANWON = 10_000;

/** 예: 8000 → "8,000만", 65000 → "6.5억", 12600 → "1.26억", 0 → "0만", -250 → "-250만". */
export function formatManwon(manwon: number): string {
  const sign = manwon < 0 ? '-' : '';
  const abs = Math.abs(manwon);
  if (abs >= EOK_IN_MANWON) {
    const eok = Math.round((abs / EOK_IN_MANWON) * 100) / 100;
    return `${sign}${eok.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}${detailFinance.unitEok}`;
  }
  return `${sign}${abs.toLocaleString('ko-KR')}${detailFinance.unitMan}`;
}

/** 성사율을 퍼센트 글로. 예: 0.5 → "50%", 0.23 → "23%". */
export function formatRatio(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}
