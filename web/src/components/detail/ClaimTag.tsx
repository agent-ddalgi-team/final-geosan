// 기업 상세 › 머리 › 이름 옆 꼬리표 "클레임 · 11/26"(#1002, PM 결정 2026-11-29).
// 클레임은 그 거래처에 대한 중요한 내용이라 상세를 열자마자 보이게 한다.
// 자료는 상세가 이미 읽는 값 하나뿐이다: 상세 응답 records.salesStep.known(질문마다 가장 최근 답 하나, 취소한 접촉은 서버가 뺀다).
// 활동 이력(/activity)의 접촉 줄에는 꼬리 질문 답이 실려 있지 않아 클레임 접촉을 셀 수 없다. 그래서 "n건"이라고 쓰지 않고,
// 가장 최근 "걸린 부분" 답이 클레임일 때만 그 접촉 날짜와 함께 보인다(그 뒤에 다른 걸린 부분을 남기면 꼬리표는 사라진다).
// 누르면 같은 화면의 "기록" 칸 제목으로 내려간다(이동만, 저장 · 요청 없음). 색만으로 알리지 않게 "클레임" 글이 늘 함께 있다.
import type { KnownSalesAnswer } from '../../api/types';
import { CLAIM_ANSWER, claimTexts } from '../../labels/ko';
import { opinionNudge, radius, typography } from '../../theme/tokens';
import { formatMonthDay } from '../../utils/time';

/** "기록" 칸(DetailSection id="detail-records")의 제목 id. 그 부품이 `${id}-heading`으로 붙인다. */
const RECORDS_HEADING_ID = 'detail-records-heading';

/** 가장 최근 "걸린 부분" 답이 클레임이면 그 답, 아니면 null. known에는 질문마다 가장 최근 답 하나만 있다. */
export function latestClaim(known: KnownSalesAnswer[] | null | undefined): KnownSalesAnswer | null {
  return (
    (known ?? []).find(
      (answer) =>
        answer.questionId === CLAIM_ANSWER.questionId && answer.answerId === CLAIM_ANSWER.answerId,
    ) ?? null
  );
}

export default function ClaimTag({ claim }: { claim: KnownSalesAnswer }) {
  const day = formatMonthDay(claim.at);
  const title = claimTexts.tagTitle(claim.answer, day);
  return (
    <button
      type="button"
      data-testid="detail-claim-tag"
      title={title}
      aria-label={`${claimTexts.tag(day)} — ${title}`}
      onClick={() => {
        document
          .getElementById(RECORDS_HEADING_ID)
          ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }}
      style={{
        display: 'inline-block',
        padding: '1px 10px',
        borderRadius: radius.tag,
        border: `1px solid ${opinionNudge.border}`,
        background: opinionNudge.bg,
        color: opinionNudge.fg,
        fontSize: typography.fontSizeSecondary,
        fontWeight: 600,
        fontFamily: 'inherit',
        lineHeight: 1.6,
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
    >
      {claimTexts.tag(day)}
    </button>
  );
}
