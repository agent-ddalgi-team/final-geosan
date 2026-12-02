// 쉬운 말 대응표 — 화면 문구의 유일한 출처(BR10.9, NFR11.4). 화면 코드에 문구를 직접 적지 않는다.
// 뒤 단위는 여기에 항목을 "추가만" 하고 기존 키를 바꾸지 않는다(U1 확장 지점 규칙).
// 분류 11개의 쉬운 말은 서버 규칙 설정(classificationLabels)이 원본이며, 아래 값은 서버 응답이 없을 때의
// 기본값이다(같은 값, 규칙 설정 BR6.3). 코드표 밖 코드는 `labelFor`가 코드 그대로를 돌려주고 콘솔에 경고한다.
import type { StatusTone } from '../theme/tokens';
import type {
  ActivityKind,
  CheckDisplay,
  ClassificationCode,
  DatasetKind,
  FilterState,
  Opinion,
  QuestionStatus,
  ReviewItemKind,
  ReviewStatus,
} from '../api/types';

/** 달러 금액을 보이는 글자로(#549). 예: 0.74 → "$0.74", 30 → "$30.00". 1센트보다 작으면 "$0.01 미만". */
export function usdText(value: number): string {
  if (value > 0 && value < 0.01) return '$0.01 미만';
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const classificationLabels: Record<ClassificationCode, string> = {
  FILTER_EXCLUDED: '대상 아님(제외)',
  FILTER_PENDING: '필수조건 확인 필요',
  OPS_PENDING: '거산 역량 확인 필요',
  NOT_EVALUATED: '평가 전',
  CONTACT_URGENT: '지금 바로 연락 검토',
  CONTACT_PLANNED: '계획해서 연락 검토',
  CONTACT_REVIEW: '확인 후 연락 검토',
  RESEARCH: '추가 조사 필요',
  CONDITIONAL_WAIT: '조건 충족 후 재검토',
  WATCH: '동향 모니터링',
  LOW: '검토 우선순위 낮음',
};

export const classificationTone: Record<ClassificationCode, StatusTone> = {
  FILTER_EXCLUDED: 'no',
  FILTER_PENDING: 'wait',
  OPS_PENDING: 'neutral',
  NOT_EVALUATED: 'neutral',
  CONTACT_URGENT: 'ok',
  CONTACT_PLANNED: 'ok',
  CONTACT_REVIEW: 'ask',
  RESEARCH: 'ask',
  CONDITIONAL_WAIT: 'neutral',
  WATCH: 'neutral',
  LOW: 'neutral',
};

export const coreEvidenceRecheckLabel = '핵심 근거 재확인 필요';

/** 거산 값 검수 상태(reviewStatus). */
export const reviewStatusLabels: Record<ReviewStatus, string> = {
  REVIEWED: '확인됨',
  PENDING: '확인 기다림',
  UNAVAILABLE: '자료 없음',
  RECHECK: '다시 확인',
};

export const reviewStatusTone: Record<ReviewStatus, StatusTone> = {
  REVIEWED: 'ok',
  PENDING: 'wait',
  UNAVAILABLE: 'neutral',
  RECHECK: 'recheck',
};

/** 요구 판정 표시값(checkDisplay). */
export const checkDisplayLabels: Record<CheckDisplay, string> = {
  PASS: '통과 (응모 가능)',
  PENDING_BLOCKS: '확인 대기 (승인 제한)',
  QUESTION_NEEDED: '질문 필요 (승인은 막지 않음)',
  LATER_STAGE: '나중 단계',
  EXCLUDED: '제외',
};

export const checkDisplayTone: Record<CheckDisplay, StatusTone> = {
  PASS: 'ok',
  PENDING_BLOCKS: 'wait',
  QUESTION_NEEDED: 'ask',
  LATER_STAGE: 'neutral',
  EXCLUDED: 'no',
};

/**
 * 의견 3값과 버튼 문구. 화면에 보이는 말만 바꿨고 저장 값(코드)은 그대로다(#697, PM 결정 2026-11-13):
 * 검토 권고 → 영업 대상, 추가 확인 필요 → 검토 중, 검토 대상 제외 → 제외.
 */
export const opinionLabels: Record<Opinion, string> = {
  WORTH_REVIEW: '영업 대상',
  NEED_CHECK: '검토 중',
  NOT_TARGET: '제외',
};

export const reqLevelLabels = {
  REQUIRED: '꼭 필요',
  PREFERRED: '있으면 좋음',
  NOT_REQUIRED: '필요 없음',
  UNKNOWN: '미확인',
} as const;

export const neededStageLabels = {
  NOW: '지금(응모)',
  LATER: '나중(양산)',
  UNKNOWN: '미확인',
} as const;

export const relationStatusLabels = {
  NEW_CONFIRMED: '신규',
  EXISTING_CONFIRMED: '기존',
  UNCONFIRMED: '확인 전',
} as const;

export const purposeLabels = {
  NEW_PROPOSAL: '신규 제안',
  FOLLOW_UP_PROPOSAL: '기존 제안 후속',
  REORDER_CHECK: '재발주 확인',
} as const;

export const certaintyLabels = {
  CONFIRMED: '사실(확인)',
  STRONG: '추정(강한)',
  WEAK: '추정(약한)',
  UNKNOWN: '미확인',
} as const;

/** 띠 문구(BR10.4). */
export const banner = {
  internalOnly: '내부용 · 고객 제출용 아님',
  virtualData: '가상 데이터 표시 중 (가상·거산 실제 사양 아님)',
  brochure: '거산 확인 전: 참고 추천이며 접촉 승인은 열리지 않습니다',
  narrowScreen: '넓은 화면에서 써 주세요 (1024px 이상)',
  reevaluated: '재평가됨',
  updatedAtPrefix: '갱신',
} as const;

/** 다섯 상태·공통 문구(BR10.7, 상세 화면 설계 3-3·4-3). */
export const states = {
  loading: '불러오는 중',
  listEmpty: '아직 추천할 기회가 없습니다. 운영자가 후보를 넣으면 여기에 나타납니다.',
  listError: '목록을 불러오지 못했습니다.',
  detailError: '상세 내용을 불러오지 못했습니다.',
  detailNotFound: '이 기회를 찾을 수 없습니다.',
  loadingSlow: '조금 오래 걸리고 있습니다',
  retry: '다시 시도',
  noRequirements: '확인된 요구 사항이 없습니다. 질문 목록을 확인해 주세요.',
  noEvidence: '아직 근거 자료가 없습니다.',
  notEvaluatedYet: '아직 평가가 없습니다. 운영자가 평가를 실행하면 여기에 나타납니다.',
  notEvaluatedCount: (n: number) => `평가 전 ${n}건`,
  noProcessLinks: '연결된 공정이 없습니다.',
} as const;

/** 의견 영역 문구(BR10.6, BR9.1). */
export const opinionArea = {
  groupLabel: '담당자 검토 의견',
  savedPrefix: '저장됨',
  savedSummaryPrefix: '의견:',
  edit: '수정',
  saveFailed: '저장하지 못했습니다. 다시 시도',
  reasonLabel: '제외 사유',
  reasonRequired: '사유를 적어 주세요',
  memoLabel: '메모(선택, 200자)',
  pickStaffFirst: '먼저 담당자를 선택해 주세요.',
  /** (#981) 관심에 담았는데 의견을 아직 안 고른 줄의 고르기 칸 아래 한 줄. */
  nudge: '검토 의견을 선택해 주세요.',
  changedByOther: '다른 담당자가 방금 바꿨습니다',
  save: '저장',
  cancel: '취소',
  saving: '저장 중',
  contactHint: '전화번호·이메일 같은 연락처는 적지 마세요.',
  previousPrefix: '이전:',
} as const;

/**
 * (#981, PM 결정 2026-11-28) 돈이 드는 단추의 글 뒤 작은 꼬리표. 💰 이모지를 대신한다.
 * 누르면 AI 비용이 드는 단추에만 붙인다(창만 여는 단추에는 붙이지 않는다).
 */
export const paidTexts = {
  tag: '유료',
} as const;

/** 공통 틀 문구. */
export const frame = {
  skipToContent: '본문으로 건너뛰기',
  // #762(PM 2026-11-16): "영업 후보 목록" → "신규 거래처 찾기". 거산의 새 거래처를 찾는 화면이라는 뜻이 바로 보이게.
  menuOpportunities: '거래처 후보',
  staffSelectLabel: '담당자',
  // #926: 맨 위 줄의 글자 크기 고르기(화면 전체 비율). 이 브라우저에 기억한다. #972: 세 가지만(90% · 100% · 115%).
  fontScaleLabel: '글자 크기',
  fontScaleOptions: { S: '작게', M: '보통', L: '크게' },
  staffPlaceholder: '담당자를 선택해 주세요',
  backToList: '목록으로',
  viewDetail: '자세히 보기',
  pageTitleList: '거래처 후보',
  pageTitleDetail: '기업 검토 상세',
  navLabel: '주 메뉴',
  staffLoadFailed: '담당자 목록을 불러오지 못했습니다. 화면을 새로고침해 주세요.',
  // #861(PM 2026-11-20): "대시보드" → "영업 홈". 숫자 모음이 아니라 오늘 할 일·방문 준비 중심인 첫 화면이라는 뜻.
  menuDashboard: '영업 홈',
  pageTitleDashboard: '영업 홈',
  menuSalesAnalysis: '영업 분석',
  pageTitleSalesAnalysis: '영업 분석',
  /** #799: 운영 담당(설정 operations.staffKeys)에게만 보이는 메뉴. */
  menuOperations: '운영 관리',
  pageTitleOperations: '운영 관리',
  /** 왼쪽 메뉴(#762): 관심 기업 화면과 메뉴 아이콘. 접으면 아이콘만 보인다. */
  menuBookmarks: '관심 기업',
  pageTitleBookmarks: '관심 기업',
  /** 왼쪽 메뉴 묶음 이름(#767). 그림은 SideMenu의 선 그림 아이콘(이모지 대신). */
  navGroupSales: '영업',
  /** #972 왼쪽 메뉴 묶음 이름 둘("분석" = 영업 분석, "운영" = 운영 관리)과 주 단추. */
  navGroupAnalysis: '분석',
  navGroupOperations: '운영',
  /** #972 [왼쪽 메뉴 › 맨 위 주 단추]. 누르면 거래처 후보 화면이 새 후보 발굴 창을 연다. */
  menuNewCandidates: '새 후보 발굴',
  sidebarCollapse: '메뉴 접기',
  /** 오른쪽 영업 코치 칸(#773). */
  coachDockTitle: '영업 코치',
  /** (#981) 영업 코치 칸 머리 오른쪽의 작은 표시. 칸 안에는 돈이 안 드는 단추도 있어 "유료"는 단추마다 따로 붙인다. */
  coachDockAi: 'AI',
  coachDockCollapse: '영업 코치 접기',
  coachDockExpand: '영업 코치 펴기',
  sidebarExpand: '메뉴 펼치기',
  /**
   * 왼쪽 메뉴 숫자 꼬리표의 뜻(#770). 손을 올리면 보이고 화면 읽기 도구가 읽는다.
   * 대시보드는 지난 일정 + 오늘 일정 + 나에게 온 전달 사항, 나머지 둘은 마지막으로 연 뒤 새로 생긴 곳.
   */
  menuBadge: {
    dashboard: (n: number) => `오늘 확인할 것 ${n}곳`,
    list: (n: number) => `새 후보 ${n}곳`,
    bookmarks: (n: number) => `새 소식 ${n}곳`,
    /** (#987) 관심 기업 옆 주황 꼬리표의 뜻(손을 올리면 보임, 화면 낭독). */
    bookmarksNoOpinion: (n: number) => `검토 의견 미입력 기업 ${n}곳`,
  },
  /**
   * (#987) 왼쪽 메뉴 "관심 기업" 옆 주황 꼬리표의 글. 예: "미입력 3"
   * (#1056) 메뉴 칸이 좁아 "검토 의견 미입력 3"은 옆으로 넘친다. 긴 뜻은 손을 올리면 보이는 menuBadge.bookmarksNoOpinion이 말한다.
   */
  menuNoOpinion: (n: number) => `미입력 ${n > 99 ? '99+' : n}`,
  /** 계정 방식(#754): 위쪽에 로그인한 사람. 예: "영업 김 님". */
  currentStaff: (name: string) => `${name} 님`,
  logout: '로그아웃',
} as const;

/** 대시보드(S4) 문구. 건수 두 구역("관심 기업"·"영업 진행")·일정·최근 기록·검색·공정/산업군 막대. */
export const dashboardTexts = {
  /** #799 운영 알림 줄(오늘 확인할 것 맨 앞). */
  alertAiUsage: (percent: number, used: string, limit: string) =>
    `AI 사용 ${percent}% (${used}/${limit})`,
  alertAiLimit: '이번 달 AI 한도에 닿아 조사·코치가 멈췄습니다',
  alertDataRefresh: (asOf: string) => `공장현황 자료(${asOf} 기준) 갱신할 때가 지났습니다`,
  alertOperationsLink: '운영 관리 →',
  calendarTitle: '일정 달력',
  calendarEmpty: '등록된 일정이 없습니다.',
  calendarHint: '일정이 있는 날짜를 선택하면 일정 상세가 표시됩니다.',
  popoverClose: '닫기',
  popoverDetail: '상세 보기',
  calendarLegendLabel: '색 설명',
  calendarToneOverdue: '기한 지남',
  calendarToneToday: '오늘',
  calendarToneSoon: '7일 안',
  calendarToneLater: '그 뒤',
  calendarCount: (count: number) => `${count}건`,
  searchLabel: '회사 이름 검색',
  searchPlaceholder: '회사 이름을 입력하세요',
  searchButton: '검색',
  countUnits: {
    NOT_CONTACTED: '곳',
    IN_CONTACT: '곳',
    QUOTE_SAMPLE: '곳',
    SCHEDULE_DUE: '건',
    BOOKMARKED: '곳',
    NO_OPINION: '곳',
    NEED_CHECK: '곳',
    ON_HOLD: '곳',
    DONE: '곳',
    WON: '곳',
  },
  /** 칸 이름. 목록 머리의 "무엇으로 걸렀는지"도 같은 말을 쓴다. */
  countNames: {
    NOT_CONTACTED: '영업 대상 · 접촉 전',
    IN_CONTACT: '접촉 중',
    QUOTE_SAMPLE: '견적·샘플',
    SCHEDULE_DUE: '이번 주 일정',
    BOOKMARKED: '관심 기업',
    NO_OPINION: '검토 의견 미입력',
    NEED_CHECK: '검토 중',
    ON_HOLD: '보류',
    DONE: '완료',
    WON: '성사',
    /** "오늘 확인할 것" 줄을 누르고 넘어온 목록의 이름(#679). 건수 칸은 아니다. */
    CHECK_LEFT: '확인할 것이 남은 관심 회사',
  },
  /** 맨 위 "오늘 확인할 것"(#679, PM 결정 2026-11-13): 저장된 값으로 센 줄 목록. AI는 쓰지 않는다. */
  todayTitle: '확인할 업무',
  todayEmpty: '확인할 업무가 없습니다.',
  todayRowNames: {
    SCHEDULE_TODAY: '오늘 일정',
    SCHEDULE_OVERDUE: '기한 경과 일정',
    CHECK_LEFT: '확인할 것이 남은 관심 회사',
    HANDOFF_FOR_ME: '나에게 온 전달 사항',
    HANDOFF_FROM_ME: '내가 보낸 전달 사항 · 확인 전',
    CONTACT_RETENTION_DUE: '보관 1년이 다가온 상대 담당자 연락처',
  },
  todayRowUnits: {
    SCHEDULE_TODAY: '건',
    SCHEDULE_OVERDUE: '건',
    CHECK_LEFT: '곳',
    HANDOFF_FOR_ME: '곳',
    HANDOFF_FROM_ME: '곳',
    CONTACT_RETENTION_DUE: '곳',
  },
  /** 한 줄 설명은 앞 2건만 적고 나머지는 "외 n". */
  todayMore: (count: number) => `외 ${count}`,
  /** #766(PM 결정 2026-11-16): 주제별 묶음 제목·아이콘과 지난 일정 단추. */
  todayGroupTitles: {
    // #925(PM 요청 2026-11-25): 실무자가 바로 알아보게 핵심 말만.
    SCHEDULE_OVERDUE: '지난 일정',
    SCHEDULE_TODAY: '오늘 일정',
    CHECK_LEFT: '확인할 회사',
    HANDOFF_FOR_ME: '받은 것',
    HANDOFF_FROM_ME: '보낸 것 · 상대 확인 전',
    // #980(PM 결정 2026-11-28): 보관 1년이 다가오면 지울지 묻는다. 저절로 지우지 않는다.
    CONTACT_RETENTION_DUE: '상대 담당자 연락처 · 보관 기한 확인',
  },
  todayRowIcons: {
    SCHEDULE_OVERDUE: '🔴',
    SCHEDULE_TODAY: '📅',
    CHECK_LEFT: '🔍',
    HANDOFF_FOR_ME: '📬',
    HANDOFF_FROM_ME: '📤',
    CONTACT_RETENTION_DUE: '🗂',
  },
  /** #980: 보관 기한 줄의 날짜. "11/28까지" */
  todayRetentionUntil: (day: string) => `${day}까지`,
  /** #854: 나에게 온 전달 사항 줄 오른쪽 [확인]. 그 회사에서 나에게 온 확인 전 전달 사항을 모두 확인한다. */
  todayHandoffConfirm: '확인',
  todayHandoffConfirmLabel: (company: string) => `${company} 전달 사항 확인`,
  todayHandoffConfirmFailed: '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  todaySeeAll: '모두 보기',
  todayMoreButton: (count: number) => `더 보기 ${count}곳`,
  todayResolveDone: '완료',
  todayResolveMove: '날짜 바꾸기',
  todayResolveDrop: '일정 취소',
  todayResolveNewDate: '새 날짜',
  todayResolveMoveSave: '옮기기',
  todayResolveFailed: '정리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  /** 두 구역(#357, 2026-11-06 PM 결정): 관심으로 고른 회사만 센다. */
  bookmarkSectionTitle: '관심 기업',
  progressSectionTitle: '영업 진행',
  progressSectionHint: '관심 기업 가운데 영업 대상으로 정한 뒤의 진행',
  /** #766(PM 결정 2026-11-16): 상세(#763)와 같은 4칸 띠의 칸 이름. 보류는 띠 아래 작은 숫자. */
  progressBandNames: {
    NOT_CONTACTED: '미접촉',
    IN_CONTACT: '접촉',
    QUOTE_SAMPLE: '견적·샘플',
    WON: '성사',
  },
  progressOnHold: (n: number) => `보류 ${n}곳`,
  /** #800: 띠 칸을 누르면 그 단계 회사가 펴진다. */
  progressOpenHint: '영업 단계를 선택하면 해당 단계의 기업 목록이 표시됩니다.',
  progressOnHoldName: '보류',
  progressListTitle: (stage: string, n: number) => `${stage} ${n}곳`,
  progressListEmpty: '이 단계 회사가 없습니다.',
  progressListLink: '목록에서 보기 →',
  progressLastContact: (daysAgo: number) =>
    daysAgo <= 0 ? '오늘 접촉' : `마지막 접촉 ${daysAgo}일 전`,
  progressNoContact: '아직 접촉 전',
  progressNext: (day: string, note: string | null) =>
    note ? `다음 ${day} ${note}` : `다음 ${day}`,
  progressNoSchedule: '일정 없음',
  progressStalled: '⚠ 멈춘 회사',
  progressMore: (n: number) => `${n}곳 더 보기`,
  /** "영업 대상 · 접촉 전" 칸의 작은 풀이: 영업하기로 정했고 아직 접촉하지 않은 곳(#697). */
  notContactedHint: '아직 연락하지 않은 곳',
  /** 관심 기업이 0곳일 때 안내 한 줄. 가운데 말이 신규 거래처 찾기로 가는 링크다(#787: 메뉴 이름 바뀜 #762). */
  bookmarkEmptyLead: '등록된 관심 기업이 없습니다.',
  bookmarkEmptyLink: '거래처 후보',
  bookmarkEmptyTail: '에서 [관심]을 선택해 등록할 수 있습니다.',
  /** 서버가 아직 옛 집계를 줄 때. 뜻이 달라진 숫자를 새 칸에 넣어 보이지 않는다. */
  countsOutdated:
    '관심 기업 건수를 아직 받지 못했습니다. 서버가 새 집계로 바뀌면 여기에 나타납니다.',
  scheduleTitle: '일정',
  scheduleEmpty: '예정된 일정이 없습니다.',
  scheduleOverdue: '지남',
  recentTitle: '최근 내 기록',
  recentEmpty: '아직 남긴 기록이 없습니다.',
  activityKinds: {
    NOTE: '메모',
    STAGE: '단계',
    CONTACT_ATTEMPT: '접촉 시도',
    SCHEDULE: '일정',
    OPINION: '의견',
  },
  breakdownProcessTitle: '공정별',
  breakdownIndustryTitle: '산업군별',
  breakdownBasis: (total: number) => `관심·진행 중·최근 12개월 성사 ${total}곳 기준`,
  breakdownProposed: 'AI 제안 포함',
  breakdownEmptyText: '등록된 관심 기업이 없습니다.',
  breakdownEmptyAction: '거래처 후보로 이동',
  loadError: '영업 홈을 불러오지 못했습니다.',
  goToList: '거래처 후보로 이동',
  // #795(PM 결정 2026-11-16): 오늘 할 일·방문 준비 중심 배치.
  /** 맨 위 날짜 줄. "11/16(월) 오늘" */
  todayDate: (day: string) => `${day} 오늘`,
  briefTitle: '오늘 브리핑',
  briefScheduleTitle: '일정',
  /** "지난 1 · 오늘 2" */
  briefScheduleCounts: (overdue: number, today: number) => `지난 ${overdue} · 오늘 ${today}`,
  briefScheduleNone: '오늘 일정 없음',
  briefHandoffTitle: '전달 사항',
  briefHandoffCount: (n: number) => `확인 전 ${n}곳`,
  /** #854: 브리핑 전달 사항 칸 두 줄. "받은 것 확인 전 2곳" · "보낸 것 확인 전 1곳" */
  briefHandoffReceived: (n: number) => `받은 것 확인 전 ${n}곳`,
  briefHandoffSent: (n: number) => `보낸 것 확인 전 ${n}곳`,
  prepTitle: '방문 준비',
  prepHint: '이번 주 방문 일정과 인근 관심 기업을 확인할 수 있습니다.',
  prepEmpty: '오늘부터 7일 안에 잡힌 일정이 없습니다.',
  prepToday: '오늘',
  prepDetail: '상세',
  prepHq: '거산',
  /** "같이 들를 곳 2곳" */
  prepNearby: (n: number) => `인근 관심 기업 ${n}곳`,
  /** 거리 화살표 위 글자. "8.2km" */
  prepKm: (km: number) => `${km.toFixed(1)}km`,
  moreTitle: '더 보기 · 관심 기업 건수 · 최근 내 기록',
  // #921(PM 결정 2026-11-25): 영업 홈을 "출근하면 · 외근 전 · 누가 봐도" 세 칸으로.
  whenWork: '출근하면',
  whenOut: '외근 전',
  whenAnyone: '누가 봐도',
  stageChipsLabel: '영업 단계',
  stageChipsHint: '영업 단계를 선택하면 아래 표에 해당 단계의 기업만 표시됩니다.',
  workTitle: '오늘 할 일',
  /** (#981) 오늘 할 일 칸 아래 알림. 예: "관심에 담고 의견을 안 고른 회사 3곳" */
  noOpinionNotice: (count: number) => `검토 의견 미입력 기업 ${count}곳`,
  noOpinionLink: '검토 의견 미입력 기업 보기',
  workEmpty: '지난 일정도 오늘 일정도 없습니다',
  handoffTitle: '전달 사항',
  handoffEmpty: '확인할 전달 사항이 없습니다',
  aiDailyTitle: 'AI 요약',
  outTitle: '이번 주 방문·연락',
  outHint: '앞으로 7일간의 일정과 인근 관심 기업을 확인할 수 있습니다.',
  tableTitle: '진행 중인 회사',
  tableHint:
    '회사마다 지금 단계 · 마지막 접촉 · 다음 일정. 진행이 지연된 기업은 노란색으로 표시됩니다.',
  /** "6곳" */
  tableCount: (n: number) => `${n}곳`,
  tableFilterAll: '전체',
  tableFilterMine: '내 담당',
  tableFilterStalled: '오래 연락 없는 회사',
  /** [영업 홈 › 진행 중인 회사 › 영업 단계 칸 아래 설명 줄 가운데] (#992) 단계를 골랐을 때만. 예: 지금 "접촉" 4곳을 보는 중 */
  tableStageOnly: (stage: string, n: number) => `지금 "${stage}" ${n}곳을 보는 중`,
  tableStageClear: '모든 단계 보기',
  tableColumns: {
    company: '회사',
    stage: '단계',
    staff: '담당',
    last: '마지막 접촉',
    next: '다음 일정',
  },
  tableNoContact: '접촉 기록 없음',
  /** "오늘" · "어제" · "5일 전" */
  tableDaysAgo: (n: number) => (n <= 0 ? '오늘' : n === 1 ? '어제' : `${n}일 전`),
  /** "지난 일정 11/21" */
  tableOverdue: (day: string) => `지난 일정 ${day}`,
  tableEmpty: '이 조건에 맞는 회사가 없습니다.',
  /**
   * [영업 홈 › 진행 중인 회사 › 표 아래 작은 안내] (#1011, PM 결정 2026-11-29) 표는 5줄 높이이고 나머지는 표 안에서 넘겨 본다.
   * 줄이 5곳을 넘을 때만. n = 아래에 더 있는 곳 수. "아래로 넘기면 나머지 3곳이 보입니다"
   */
  tableScrollHint: (n: number) => `아래로 스크롤하면 나머지 ${n}곳이 보입니다.`,
  /** 넘겨 보는 표 상자의 이름(화면 낭독 · 키보드로 넘길 때). */
  tableScrollLabel: '진행 중인 회사 목록, 아래로 넘겨 더 보기',
  // #925: 방문 목록은 오늘 할 일 아래, 지도 칸은 지도 | 같이 들를 곳만.
  mapTitle: '지도',
  // #927(시안): 오늘 할 일 한 줄의 왼쪽 표시와 지난 일정 아래 작은 글.
  /** #927 영업 홈 점 달력 머리. "11월 일정" */
  calendarDotsTitle: (month: number) => `${month}월 일정`,
  scheduleTagOverdue: '지난 일정',
  scheduleTagToday: '오늘',
  /** "11/21(금) 예정이었음" */
  scheduleWasDue: (day: string) => `${day} 예정이었음`,
  mapHint: '방문 기준 기업을 선택하면 인근 관심 기업이 표시됩니다.',
  // #972(새 디자인, PM 결정 2026-11-27): 인사말 줄 · 단계 숫자 카드.
  // (#1027, PM 결정 2026-11-30: "먼저 볼 후보"는 거래처 후보 맨 위로 옮겼고(→ listTop), "월별 접촉 추세"는 영업 홈에서 뺐다)
  /** [영업 홈 › 맨 위 인사말] "안녕하세요, 영업 김 님". 이름을 모르면 지금 제목("영업 홈")을 그대로 보인다. */
  greeting: (name: string) => `안녕하세요, ${name} 님`,
  /** [영업 홈 › 인사말 아래 줄] "11월 27일 금요일" */
  greetingDate: (month: number, day: number, weekday: string) =>
    `${month}월 ${day}일 ${weekday}요일`,
  /** [영업 홈 › 인사말 아래 줄] "오늘 챙길 일 4건" = 지난 일정 + 오늘 일정 + 받은 전달 사항(왼쪽 메뉴 숫자와 같은 뜻). */
  greetingTodoLead: '확인할 업무',
  greetingTodoCount: (n: number) => `${n}건`,
  /** [영업 홈 › 진행 중인 회사 › 작은 단계 칸] 화면 낭독기가 읽는 말. "멈춘 회사 2곳" (보이는 꼬리표는 stageCellStalled) */
  stageCardStalled: (n: number) => `멈춘 회사 ${n}곳`,
  /**
   * [영업 홈 › 진행 중인 회사 › 영업 단계 칸 › 숫자 옆 꼬리표] (#976 → #992) "+1" = 이번 주(월요일~오늘)에 이 칸으로
   * 들어온 회사 수. #992에서 "+1 이번 주"를 "+1"로 줄였다(뜻은 칸 아래 설명 줄과 읽는 말 stageCardEnteredHint가 말한다).
   */
  stageCardEntered: (n: number) => `+${n}`,
  /** 화면 낭독기·손 올림 글. "이번 주에 이 단계로 들어온 회사 1곳" */
  stageCardEnteredHint: (n: number) => `이번 주 이 단계에 진입한 기업 ${n}곳`,
  /** [영업 홈 › 오늘 할 일 제목 옆] "3건" = 지난 일정 + 오늘 일정. */
  workCount: (n: number) => `${n}건`,
  /** [영업 홈 › 이번 주 방문·연락 제목 옆] "오늘부터 7일 · 3곳" */
  outCount: (days: number, n: number) => `오늘부터 ${days}일 · ${n}곳`,
  /** [영업 홈 › 진행 중인 회사 표 › 회사 이름 옆] 오래 연락이 없는 회사 꼬리표. */
  tableStalledTag: '멈춘 회사',
  // #983(PM이 고른 시안 2026-11-28): 진행 중인 회사 카드 안 작은 단계 칸 · 표에서 바로 일정 잡기 · 작은 달력.
  /** [영업 홈 › 진행 중인 회사 › 작은 단계 칸 › 주의 꼬리표] "멈춤 1" = 그 단계에서 멈춘 회사 수. */
  stageCellStalled: (n: number) => `멈춤 ${n}`,
  /** [영업 홈 › 진행 중인 회사 › 작은 단계 칸] 화면 낭독기가 읽는 단추 이름의 숫자 뒤("접촉 4곳"). #992부터 칸에는 숫자만 보인다. */
  stageCellUnit: '곳',
  /** [영업 홈 › 진행 중인 회사 › 영업 단계 칸 아래 설명 줄 앞] (#992) */
  stageCellHint: '단계를 선택하면 해당 단계의 기업만 보입니다.',
  /** [영업 홈 › 진행 중인 회사 › 영업 단계 칸 아래 설명 줄 끝] (#992) "+n" 꼬리표가 하나라도 보일 때만. "+2"는 보기로 든 숫자다. */
  stageHintEntered: '‘+2’는 이번 주 이 단계에 진입한 기업 수입니다.',
  /** [영업 홈 › 진행 중인 회사 표 › 다음 일정 칸] 일정이 없으면 [일정 잡기], 있으면 [바꾸기]. */
  tableScheduleNew: '일정 등록',
  tableScheduleChange: '수정',
  /** 화면 낭독기가 읽는 단추 이름. "가상정밀 일정 잡기" */
  tableScheduleNewLabel: (company: string) => `${company} 일정 등록`,
  tableScheduleChangeLabel: (company: string) => `${company} 일정 수정`,
  /** [영업 홈 › 진행 중인 회사 표 위] 보기 전용 · 담당자를 고르기 전에는 일정 단추가 눌리지 않는다. */
  tablePickStaffFirst: '먼저 담당자를 선택해 주세요.',
  /** [왼쪽 메뉴 › 달력] 풀이 줄: 칸 색의 뜻. */
  calendarMiniHas: '일정',
  calendarMiniOverdue: '지난 일정',
  calendarMiniHint: '날짜를 선택하면 일정을 볼 수 있습니다.',
  /** [왼쪽 메뉴 › 달력 › 날짜 단추] 화면 낭독기가 읽는 말. "12월 4일, 일정 2건" · "12월 5일, 일정 없음" */
  calendarDayLabel: (month: number, day: number, count: number, overdue: boolean, today: boolean) =>
    [
      `${month}월 ${day}일`,
      today ? '오늘' : null,
      count > 0 ? `일정 ${count}건` : '일정 없음',
      overdue ? '지난 일정 있음' : null,
    ]
      .filter(Boolean)
      .join(', '),
  /** [왼쪽 메뉴 › 달력 › 날짜를 누르면 뜨는 창 머리] "12월 23일 (수)" */
  calendarPopoverDay: (month: number, day: number, weekday: string) =>
    `${month}월 ${day}일 (${weekday})`,
  calendarPopoverCount: (n: number) => `일정 ${n}건`,
  calendarPopoverNone: '일정 없음',
  /** [왼쪽 메뉴 › 달력] 일정을 읽는 중 · 못 읽었을 때. 메뉴는 그대로 쓸 수 있다. */
  sideCalendarLoading: '일정을 불러오는 중입니다',
  sideCalendarError: '일정을 불러오지 못했습니다',
  /** 전에 읽은 일정은 있는데 다시 읽기에 실패했을 때 달력 아래 한 줄. 보이는 달력은 앞서 읽은 값이다. */
  sideCalendarStale: '새 일정을 읽지 못했습니다. 앞서 읽은 일정입니다.',
  sideCalendarRetry: '다시 읽기',
} as const;

/**
 * 바로 일정 잡기 칸(#983): 영업 홈 "진행 중인 회사" 표의 다음 일정 칸에서 펴진다(기업 상세에서도 같은 부품을 쓴다).
 * 저장은 기업 상세의 [일정 잡기]와 같다(지금 단계는 그대로 두고 다음 일정만 바꾼 새 기록).
 */
export const scheduleQuickEdit = {
  groupLabel: '다음 일정 등록',
  dateLabel: '날짜',
  kindLabel: '종류',
  kindPlaceholder: '일정 유형 선택',
  noteLabel: '내용',
  notePlaceholder: '할 일 한 줄',
  save: '저장',
  cancel: '취소',
  /** "지금 일정: 11/18 방문 (지남) → 저장하면 이 일정으로 바뀌고 달력에도 바로 보입니다" */
  currentLine: (day: string, note: string, overdue: boolean) =>
    `현재 일정 ${[day, note].filter(Boolean).join(' ')}${overdue ? ' (기한 경과)' : ''} · 저장하면 달력에 반영됩니다.`,
  noCurrentLine: '현재 일정 없음 · 저장하면 달력에 반영됩니다.',
  kindHint: '유형을 선택하면 기본 내용이 채워집니다. 수정할 수 있습니다.',
  datePast: '오늘 또는 이후 날짜를 선택해 주세요.',
  saved: '저장됨',
  saveFailed: '저장하지 못했습니다. 다시 시도',
  /** 저장 전에 그 회사의 지금 단계를 읽지 못했을 때. 저장 요청은 보내지 않는다. */
  loadFailed: '지금 단계를 읽지 못해 저장하지 않았습니다. 다시 시도',
  /** 그 사이 다른 기록이 저장돼 서버가 막았을 때(409) 서버 안내 뒤에 붙는 단추. */
  reload: '다시 읽기',
  pickStaffFirst: '먼저 담당자를 선택해 주세요.',
} as const;

/** #980(PM 결정 2026-11-28, 시안 "기업 상세 일정 잡기") 기업 상세 영업 코치 맨 위 "다음 일정" 칸. */
export const coachScheduleTexts = {
  title: '다음 일정',
  none: '일정 없음',
  add: '일정 등록',
  change: '바꾸기',
  overdue: '지난 일정',
} as const;

/** '이'/'가': 끝 글자에 받침이 있으면 '이', 없으면 '가'. 한글이 아니면(영문 키 등) '이(가)'. */
function subjectMark(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (Number.isNaN(code) || code < 0 || code >= 11172) return '이(가)';
  return code % 28 === 0 ? '가' : '이';
}

/**
 * 달력 날짜 메모(#984, PM 결정 2026-11-28): 어느 날짜든 짧은 메모를 남기고 팀이 함께 본다.
 * 달력에서 날짜를 누르면 뜨는 창의 메모 칸, 달력 칸의 메모 표시, 영업 홈 "오늘 할 일"의 메모 줄이 쓴다.
 * 메모는 AI · 엑셀로 내보내지 않는다(비용 없음, "유료" 꼬리표 없음).
 */
export const dayMemo = {
  /** [달력 › 날짜를 누르면 뜨는 창 › 메모 칸 제목] */
  title: '메모',
  /** 화면 낭독기가 읽는 메모 목록 이름. "12월 9일 (수) 메모" */
  listLabel: (day: string) => `${day} 메모`,
  /** [메모 칸] 그날 메모가 없을 때. */
  empty: '이 날짜에 남긴 메모가 없습니다',
  loading: '메모를 불러오는 중입니다',
  /** [메모 칸] 메모를 못 읽었을 때. 달력 · 일정은 그대로 쓸 수 있다. */
  loadError: '메모를 불러오지 못했습니다',
  /** 전에 읽은 메모는 있는데 다시 읽기에 실패했을 때. 보이는 메모는 앞서 읽은 값이다. */
  stale: '새 메모를 읽지 못했습니다. 앞서 읽은 메모입니다.',
  retry: '다시 읽기',
  /** [메모 칸 › 한 건 아래 작은 글] "영업 담당 · 11/28 17:40" (이름이 없으면 담당자 키) */
  byline: (name: string, when: string | null) => [name, when].filter(Boolean).join(' · '),
  /** [메모 칸 › 내가 쓴 메모] */
  remove: '삭제',
  /** 화면 낭독기가 읽는 단추 이름. "메모 지우기: 오전 안전 교육" */
  removeLabel: (text: string) => `메모 삭제: ${text}`,
  removeFailed: '메모를 삭제하지 못했습니다. 다시 시도해 주세요.',
  /** [메모 칸 › 입력 칸] 화면 낭독기가 읽는 이름과 흐린 안내 글. */
  inputLabel: '이 날짜에 메모 남기기',
  placeholder: (max: number) => `이 날짜에 짧은 메모 남기기 (${max}자)`,
  save: '저장',
  saveFailed: '메모를 저장하지 못했습니다. 다시 시도해 주세요.',
  /** [메모 칸 맨 아래 작은 글] */
  hint: '팀에서 함께 볼 수 있으며, 해당 날짜에는 영업 홈의 확인할 업무에도 표시됩니다. AI와 엑셀로는 내보내지 않습니다.',
  /** [달력 › 풀이 줄] 테두리가 있는 칸의 뜻. */
  legend: '메모',
  /** [달력 › 날짜 단추] 화면 낭독기 · 손 올림 글 끝에 붙는다. "12월 9일, 일정 없음, 메모 2건" */
  dayCount: (n: number) => `메모 ${n}건`,
  /** [달력 › 풀이 아래 한 줄] 메모를 쓰는 달력에서는 이 글을 보인다. */
  calendarHint: '날짜를 선택하면 일정과 메모를 볼 수 있습니다.',
  /** [영업 홈 › 오늘 할 일 › 메모 줄] 왼쪽 작은 꼬리표. */
  todayTag: '메모',
  /** 화면 낭독기가 읽는 목록 이름. */
  todayListLabel: '오늘 날짜의 달력 메모',
  /** [영업 홈 › 오늘 할 일 › 메모 줄 아랫줄] "달력 메모 · 영업 담당이 11/26에 적음" */
  todayMeta: (name: string, day: string | null) =>
    day
      ? `달력 메모 · ${name}${subjectMark(name)} ${day}에 적음`
      : `달력 메모 · ${name}${subjectMark(name)} 적음`,
  /** [영업 홈 › 오늘 할 일] 오늘 날짜의 메모를 못 읽었을 때. */
  todayLoadError: '오늘 날짜의 달력 메모를 불러오지 못했습니다',
} as const;

/** 대시보드 지도(#226·#641). 회사 이름·단계·거리는 우리 쪽 말풍선에만 쓰고 지도 SDK에는 넘기지 않는다. */
export const dashboardMapTexts = {
  title: '거산 주변 지도',
  loadError: '지도 정보를 불러오지 못했습니다.',
  hqLabel: '거산 본사',
  ringLabel: (km: number) => `${km}km`,
  groups: {
    INTERESTED: '관심',
    IN_PROGRESS: '진행 중',
    WON_THIS_YEAR: '올해 성공',
  },
  legendTitle: '범례',
  pointAria: (name: string, group: string, km: number) => `${name} · ${group} · ${km}km`,
  distance: (km: number) => `거산에서 ${km}km`,
  callout: '회사 정보',
  detailLink: '자세히 보기',
  close: '닫기',
  missingCoordinates: (count: number) => `좌표 없는 회사 ${count}곳`,
  emptyText: '등록된 관심 기업이 없습니다.',
  emptyAction: '거래처 후보로 이동',
  /** 네이버 지도 연결 전 자리표시. 원과 점의 상대 위치만 보인다. */
  placeholder: '지도 배경은 준비 중입니다. 원과 점의 상대 위치만 보여요.',
  /** 네이버 지도(#671)를 불러오는 동안. */
  mapLoading: '네이버 지도를 불러오는 중입니다.',
  /** 키 인증(허용 URL 미등록 등)·네트워크 실패. 원·점은 자리표시로 계속 보인다. */
  mapFailed: '네이버 지도를 불러오지 못해 원과 점의 상대 위치만 보여요.',
  /** 낭독기용 점 목록 이름. */
  pointList: '지도에 표시된 회사',
  /** "같이 들를 곳"(#673): 방문할 회사(진행 중·관심) 근처 반경 안 후보. */
  visitTitle: '인근 관심 기업',
  visitPickBase: '방문 기준으로 선택',
  visitClusterIncludes: (name: string) => `${name} 포함`,
  visitClusterMore: (count: number) => `외 ${count}곳`,
  visitHint: (km: number) =>
    `방문 기준 기업에서 ${km}km 이내인 관심 기업입니다. 기업을 선택하면 지도에 위치가 표시됩니다.`,
  /** 묶음 줄: "진행 중 · (주)정진에어로스페이스 · 거산에서 6km" 뒤에 "근처 3곳". */
  visitNearbyCount: (count: number) => `근처 ${count}곳`,
  /** 넓힌 줄(#743, PM 결정 2026-11-14): "(10km 안 · 5km 안이 5곳 미만)". */
  visitWidened: (radiusKm: number, baseKm: number, below: number) =>
    `(${radiusKm}km 안 · ${baseKm}km 안이 ${below}곳 미만)`,
  /** 근처 회사 줄: "1.8km · 관심". */
  visitNearbyDistance: (km: number) => `${km}km`,
  /** 근처 후보 말풍선: "코파스 주식회사에서 1.5km". */
  fromAnchor: (name: string, km: number) => `${name}에서 ${km}km`,
  visitMore: (count: number) => `${count}곳 더 보기`,
  visitNone: '이 반경 안에 인근 관심 기업이 없습니다.',
  visitEmpty: '진행 중이거나 관심 기업으로 등록된 방문 후보가 없습니다.',
} as const;

/** 카드·상세 줄 머리말. */
export const cardRows = {
  reason: '추천 근거',
  blocker: '검토사항',
  /** 확정된 공정이 없고 AI 제안만 있는 회사의 검토사항 줄 뒤에 붙는다(#659). "맞는 공정이 아직 확인 전 · AI 제안 5개" */
  processUnconfirmed: (count: number) => `맞는 공정이 아직 확인 전 · AI 제안 ${count}개`,
  /**
   * 필수조건 가운데 확인 전인 조건(#659, 서버 checkPoints). 검토사항 줄에 서버 문장 대신 보인다.
   * 앞 3개만 적고 나머지는 "외 n개". 예: "확인할 것: 거래 관계 · 아노다이징 적용 부품의 소재"
   */
  checkPoints: (points: string[]) =>
    `확인할 것: ${points.slice(0, 3).join(' · ')}${points.length > 3 ? ` 외 ${points.length - 3}개` : ''}`,
  /**
   * 핵심 근거를 다시 확인해야 하는 이유(#659, 서버 coreEvidenceGaps). 앞 2개만 적고 나머지는 "외 n개".
   * 예: "핵심 근거 부족: 표면처리가 필요한 제품·부품 생산 근거 없음"
   */
  coreEvidenceGaps: (gaps: string[]) =>
    `핵심 근거 부족: ${gaps.slice(0, 2).join(' · ')}${gaps.length > 2 ? ` 외 ${gaps.length - 2}개` : ''}`,
  /**
   * 카드 검토사항 줄의 낱말(#659, PM 지시 2026-11-13): 긴 문장 대신 "확인할 것: 공정 · 소재 · 근거 부족"처럼 보인다.
   * 약한 추정뿐·근거 없음은 구분하지 않고 "근거 부족" 하나로 쓴다. 긴 문장은 상세 화면에서 읽는다.
   */
  checkWords: { process: '공정', material: '소재', evidence: '근거 부족', supplyTier: '1차/2·3차' },
  /**
   * 낱말(공정·소재·근거 부족)을 먼저 적고, 이름 그대로 보이는 조건(필수 요구 이름 등)은 앞 3개 + "외 n개".
   * 예: "확인할 것: 공정 · 소재 · 근거 부족", "확인할 것: 소재 · 방산 납품 자격 · RoHS · ISO 9001 외 1개"
   */
  checkWordsLine: (words: string[], names: string[]) =>
    `확인할 것: ${[...words, ...names.slice(0, 3)].join(' · ')}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''}`,
  nextAction: '후속 조치',
  rankPrefix: '순위',
  scorePrefix: '점수',
  blocksApproval: '(승인 제한)',
  notBlocksApproval: '(승인은 막지 않음)',
  virtualTag: '가상 사례',
  referenceScorePrefix: '참고',
  reevaluated: '재평가됨',
  brochureTag: '거산 확인 전',
} as const;

/** 점수 옆 꼬리표(#264). 거래 확인 전 점수는 흐리게 보이고, 거래 중으로 확인된 회사는 "기존 거래처"가 붙는다. */
export const scoreTags = {
  pending: '거래 확인 전',
  existing: '기존 거래처',
  /**
   * AI가 조사 근거로 낸 값으로 계산된 점수(#498, 계약 C1 #286). 사람이 확정하기 전까지 흐리게 보인다.
   * (바뀜 #744, PM 결정 2026-11-14) "AI 제안 · 확인 전" → "근거로 낸 점수 · 확인 전". 글자만 바꿨다.
   */
  aiProposal: '근거로 낸 점수 · 확인 전',
} as const;

/** 상세 제목 아래 회사 홈페이지 링크 글(#175, 용어 #202). 홍보관(블로그) 주소도 있어 "기업 소개 페이지"로 쓴다. */
export const homepageLinkLabel = '기업 소개 페이지';

/** 점수 글자를 화면 낭독용으로 읽는 문구(#183). '판정'이 아니라 '조사'로 쓴다. */
export const scoreAria = {
  label: (score: string, done: string, total: string, reference: boolean) =>
    `${reference ? '참고 ' : ''}점수 ${score}점, ${total}개 항목 중 ${done}개 조사`,
  unavailable: '점수 산정 전',
};

/**
 * 상세 영역 제목(BR10.5 순서).
 * 2026-11-13 PM 결정(#659): "고객이 요구하는 것과 거산의 준비 상태" 구역을 화면에서 빼고 번호를 다시 매겼다.
 * `requirements`는 지금 화면이 쓰지 않는 키다(구역 부품을 다시 쓸 때를 위해 남긴다).
 * 같은 날 PM 지시로 "공정 적합성 검토" 구역도 화면에서 빼고(검토사항 맨 위 한 줄이 대신한다) 번호를 1~3으로 매겼다.
 * `processLinks`도 지금 화면이 쓰지 않는 키다.
 */
export const detailSections = {
  // #980(PM 결정 2026-11-28): 상세 순서를 바꾸며 제목 앞 번호(1. 2. 3.)를 뺐다.
  /** 2026-11-13 PM 결정(#674): 추천 근거와 근거 자료를 한 구역으로 합치고 제목을 바꿨다(전에는 "1. 추천 근거와 후속 조치"). */
  reasons: '선정 근거',
  /** 2026-11-13 PM 결정(#674): 검토사항을 읽기 전용 목록으로 바꾼 구역. */
  callChecklist: '통화에서 확인할 것',
  requirements: '고객이 요구하는 것과 거산의 준비 상태',
  processLinks: '공정 적합성 검토',
  evidence: '근거 자료',
  scores: '점수 자세히 보기',
  estimateMark: '(추정)',
  questionsHeading: '거산 역량 확인사항',
  questionsHint:
    '거산 회사소개서에서 가져온 평가 정보입니다. 거산이 확인하면 검수를 완료하고 다시 평가합니다. 상대 기업에 물을 질문은 후속 조치에서 볼 수 있습니다.',
  expandQuestions: (n: number) => `나머지 ${n}개 펼치기`,
  collapseQuestions: '접기',
  approvalEligible: '승인 가능 여부',
  requirementsTableLabel: '요구 판정 표',
  requirementColumns: {
    name: '요구',
    level: '꼭 필요한가',
    stage: '언제 필요',
    capability: '거산 상태',
    result: '판정',
  },
} as const;

/** 쪽 넘김 문구. */
export const pagination = {
  total: (from: number, to: number, total: number) => `${from}~${to} / ${total}건`,
  perPage: '20건씩',
  totalLine: (total: number) => `전체 ${total}곳`,
} as const;

/** 오류 응답에 쓰는 보조 문구(ref는 작게). */
export const errorTexts = {
  refPrefix: '문의 시 이 번호:',
  network: '서버에 연결하지 못했습니다.',
  timeout: '응답이 너무 오래 걸립니다 (10초).',
  nextActionDefault: '잠시 뒤 다시 시도해 주세요.',
} as const;

/**
 * 코드 → 쉬운 말. 코드표 밖 코드는 코드 그대로를 돌려주고 콘솔 경고를 남긴다(조용히 빈 글자를 보이지 않음).
 * 서버에서 받은 대응표(/config/ui classificationLabels)가 있으면 그것을 먼저 쓴다.
 */
export function labelFor<K extends string>(
  table: Record<K, string>,
  code: string,
  overrides?: Record<string, string>,
): string {
  if (overrides && code in overrides) return overrides[code];
  if (code in table) return table[code as K];
  console.warn(`쉬운 말 대응표에 없는 코드: ${code}`);
  return code;
}

// ---------- 상세 화면(S2) 문구 — 추가만 ----------

export const detailHeader = {
  relation: '고객 관계',
  purpose: '대응',
  owner: '담당',
  /** #803: 머리 단추들 아래 한 번만 보이는 안내(전에는 단추마다 붙었다). */
  pickStaffOnce: '관심 기업 등록, AI 재조사, 기록 저장을 하려면 담당자를 선택해 주세요.',
} as const;

/**
 * 기업 상세 "재무" 칸(#1020, PM 결정 2026-11-29 캔버스 "7-수정안 2"). 연보라 요약 상자 바로 아래.
 * 금액은 억 · 만 단위로 줄이고(원 단위 전체 금액은 출처에서 본다), 처음엔 펼쳐 있고 접어 둘 수 있다.
 */
export const detailFinance = {
  // (바뀜 #1024, PM 결정 2026-11-30) 예전: '재무'.
  title: '재무정보',
  tag: '공시 자료',
  hide: '접기',
  show: '펼치기',
  hideAria: '재무정보 칸 접기',
  showAria: '재무정보 칸 펼치기',
  /** 접었을 때 제목 옆. 예: "숨김 · 2025년 결산 4개 항목". */
  hiddenSummary: (year: number, count: number) => `숨김 · ${year}년 결산 ${count}개 항목`,
  none: '공시 재무 없음 — 작은 회사·개인사업자는 대부분 공시하지 않습니다',
  revenue: '연매출',
  operatingProfit: '영업이익',
  netIncome: '순이익',
  liabilities: '부채',
  missing: '미확인',
  fiscalYear: (year: number) => `${year}년 결산`,
  /** #1024: 네 칸 나란히의 작은 글(좁아서 "결산"은 출처 줄에). 예: "2025년". */
  yearShort: (year: number) => `${year}년`,
  /** 영업이익 아래. 같은 해 매출이 있을 때만. 예: "매출의 8%". */
  ofRevenue: (percent: number) => `매출의 ${percent}%`,
  /** 부채 아래. 같은 해 자산이 있을 때만. 예: "자산의 59%"(#1024, 자산 금액은 출처 줄에). */
  ofAssets: (percent: number) => `자산의 ${percent}%`,
  /** 출처 줄의 자산 금액. 예: "자산 55.1억". */
  assets: (amount: string) => `자산 ${amount}`,
  scope: { OFS: '개별 재무제표', CFS: '연결 재무제표' },
  source: '출처',
  /** 금액 단위. */
  unitJo: '조',
  unitEok: '억',
  unitMan: '만',
  unitWon: '원',
} as const;

/**
 * [기업 상세 › 예상 거래](#1025, PM 결정 2026-11-30). 담당자가 직접 적는 추정 금액(예상 연 매출 · 원가 · 단가)과
 * 지금 단계의 성사율 · 기대 매출 · 기대 이익. 프로그램은 단가 · 견적 금액을 정해 주지 않는다.
 * 이 칸의 글은 이 묶음 안에만 더한다.
 */
export const dealEstimateTexts = {
  title: '예상 거래',
  /** 단가 단위(C0 dealPriceUnit). 예: "kg당 1,200원" */
  priceUnit: { KG: 'kg당', PIECE: '개당', SQM: '㎡당', LOT: '로트당' },
  /** 제목 옆 작은 글. */
  hint: '담당자가 적은 추정 · 거산 쪽 숫자',
  hintNew: '담당자가 적는 추정 · 거산 쪽 숫자',
  hintEditing: '수정 중 · 저장하면 이전 값은 변경 이력에 남습니다',
  edit: '수정',
  remove: '삭제',
  cancel: '취소',
  save: '저장',
  add: '예상 금액 적기',
  loading: '불러오는 중…',
  loadFailed: '예상 거래 금액을 불러오지 못했습니다',
  retry: '다시 읽기',
  /** 숫자 세 칸. */
  revenue: '예상 연 매출',
  cost: '예상 원가',
  profit: '예상 이익',
  costMissing: '미입력',
  profitMissing: '—',
  profitNeedsCost: '원가를 적으면 계산됩니다',
  margin: (percent: number) => `이익률 ${percent}%`,
  /** 숫자 아래 한 줄: "단가 kg당 1,200원 · 기준 "월 5.5톤 · 아연도금" · 영업 담당 · 11/30" */
  unitPriceLead: '단가',
  unitPrice: (unit: string, won: string) => `${unit} ${won}원`,
  basisLead: '기준',
  quoted: (text: string) => `"${text}"`,
  /** 단계 상자. 예: "지금 단계 자료·견적의 성사율 50% (지난 기록 10곳 가운데 5곳 성사)" */
  stageLead: '현재 영업 단계',
  stageRateJoin: '의 성사율',
  stageSample: (closed: number, won: number) => `(결과가 확정된 기업 ${closed}곳 중 ${won}곳 성사)`,
  expectedRevenue: '기대 매출',
  expectedProfit: '기대 이익',
  /** 표본이 적어 성사율을 내지 않을 때. 단계 이름 다섯 개가 모두 받침으로 끝나 "은"을 쓴다. */
  stageHeld: (closed: number) =>
    closed > 0
      ? `은 성사율 산정 보류 상태입니다. 표본 ${closed}곳이 최소 기준에 미달합니다.`
      : '은 성사·거절 기록이 없어 성사율 산정을 보류합니다.',
  notContacted: '아직 접촉 전이라 영업 분석 합계에는 들어가지 않습니다',
  wonCompany: '이 금액은 영업 분석의 성사 기업 항목에 표시됩니다.',
  notInProgress: '진행 중이 아니라 영업 분석 합계에는 들어가지 않습니다',
  /** 지난 값. 예: "지난 값 2개", 줄은 "11/20 · 매출 7,000만 · 원가 5,700만 · 이익 1,300만(19%) · kg당 1,150원 · "메모"" */
  history: (count: number) => `변경 이력 ${count}건`,
  historyRevenue: (amount: string) => `매출 ${amount}`,
  historyCost: (amount: string) => `원가 ${amount}`,
  historyProfit: (amount: string, percent: number | null) =>
    percent === null ? `이익 ${amount}` : `이익 ${amount}(${percent}%)`,
  removeCurrentAria: '현재 값 삭제',
  removeHistoryAria: (date: string) => `${date} 값 삭제`,
  removeConfirm: '예상 거래 항목 삭제',
  removeCurrentNote: '삭제하면 직전 값이 현재 값으로 표시됩니다.',
  removeFailed: '삭제하지 못했습니다.',
  /** 아직 안 적었을 때 한 줄. stepLabel은 새 영업기회로 세는 세부 단계 이름("수요 확인"). */
  empty: '아직 적은 금액이 없습니다',
  emptyHint: (stepLabel: string) => `${stepLabel} 단계부터 적어 두면 영업 분석에 합쳐집니다`,
  /** 적는 칸. */
  revenueLabel: '예상 연 매출(필수)',
  revenueHelp: '1년에 이 회사에서 나올 매출 추정',
  costLabel: '예상 원가(선택)',
  costHelp: '비우면 이익은 계산하지 않음',
  unitPriceLabel: '단가(선택)',
  unitPriceHelp: '그때 기준 단가',
  unitLabel: '단가 단위',
  noteLabel: (max: number) => `기준 메모(선택 · ${max}자)`,
  notePlaceholder: '예: 월 5.5톤 · 아연도금',
  noteLeft: (left: number) => (left >= 0 ? `${left}자 남음` : `${-left}자 넘음`),
  manwonSuffix: '만 원',
  wonSuffix: '원',
  /** 저장 전 미리 보기: "저장하면 → 예상 이익 1,600만 · 이익률 20% (매출 − 원가, 프로그램은 빼기만 합니다)" */
  previewLead: '저장하면 →',
  previewNote: '(매출 − 원가, 프로그램은 빼기만 합니다)',
  /** 칸 아래 오류 글(서버의 400 글과 같은 뜻). */
  revenueRequired: '예상 연 매출을 적어 주세요.',
  notNumber: '소수점 없이 숫자만 적어 주세요. 쉼표는 괜찮습니다.',
  manwonRange: (min: number, max: string) => `${min} ~ ${max}만 원 사이로 적어 주세요.`,
  wonRange: (min: number, max: string) => `${min} ~ ${max}원 사이로 적어 주세요.`,
  unitRequired: '단가 단위를 선택해 주세요.',
  unitWithoutPrice: '단가를 입력하거나 선택한 단위를 해제해 주세요.',
  noteTooLong: (max: number) => `${max}자 이내로 적어 주세요.`,
  saveFailed: '저장하지 못했습니다',
  footnote:
    '프로그램이 단가·견적을 정해 주지 않습니다. 담당자가 적은 추정이며 영업 코치·엑셀·보고서로 나가지 않습니다.',
} as const;

/**
 * #803 오른쪽 영업 코치 판의 칸 제목. #847(PM 결정 2026-11-17): "확인사항"(이전 맥락에 맞춰 물을 것, 주제별 체크)과
 * "대화 기록"(이번 통화 메모·결과). 확정된 것(들은 답·단계·다음 일정)은 왼쪽 영업 단계 아래로 옮겼다.
 */
export const coachSteps = {
  before: '확인사항',
  record: '대화 기록',
  /** "알아낸 것"을 접은 묶음 제목. */
  knownFold: (n: number) => `지금까지 확인한 사항 ${n}건`,
} as const;

/** #847 상세 "한눈에 › 공정" 옆 [고치기](PM 결정 2026-11-17: 거산 쪽 확인 질문 대신 나중에 고친다). */
export const processFixTexts = {
  edit: '수정',
  save: '저장',
  cancel: '취소',
  groupLabel: '기업 공정 선택',
  hint: '선택한 공정이 해당 기업의 전체 공정으로 등록됩니다. 저장하면 점수를 다시 계산합니다.',
  saveFailed: '공정을 저장하지 못했습니다.',
} as const;

/**
 * #958 상세 "한눈에 › 소재" 옆 [고치기](PM 결정 2026-11-26). 소재는 회사당 하나이고 확정 공정 모두에 적용된다.
 * 회사를 직접 넣었거나 조사가 못 찾은 소재를 통화 뒤 넣는다.
 */
export const materialFixTexts = {
  edit: '수정',
  save: '저장',
  cancel: '취소',
  groupLabel: '기업 부품 소재 선택',
  hint: '확정한 공정 모두에 이 소재를 씁니다. 거산이 그 소재를 처리하지 않는 공정은 제외로 바뀝니다. 저장하면 점수를 다시 계산합니다.',
  needProcess: '공정을 먼저 선택해 주세요. 공정을 선택하면 소재를 등록할 수 있습니다.',
  saveFailed: '소재를 저장하지 못했습니다.',
} as const;

/**
 * #958 상세 "한눈에 › 어떤 회사"의 주소·회사 이름 [고치기](PM 결정 2026-11-26).
 * 주소는 모든 회사, 회사 이름은 직접 넣은 회사만. 주소를 바꾸면 거리·지도를 다시 계산한다.
 */
export const companyInfoFixTexts = {
  editAddress: '주소 수정',
  addAddress: '주소 등록',
  editName: '기업명 수정',
  addressLabel: '주소',
  nameLabel: '회사 이름',
  addressHint: '저장하면 거산까지 거리와 지도를 새 주소로 다시 계산합니다.',
  nameHint:
    '직접 넣은 회사라 이름을 고칠 수 있습니다. 같은 이름의 회사가 있으면 같은 회사인지 확인 목록에 올라갑니다.',
  contactWarning: '전화번호·이메일은 적지 마세요.',
  save: '저장',
  cancel: '취소',
  saveFailed: '저장하지 못했습니다.',
} as const;

/** #980(PM 결정 2026-11-28) 대표번호·대표명 [고치기]. 빈 칸으로 저장하면 지운다. */
export const companyFieldFixTexts = {
  edit: '수정',
  add: '등록',
  phoneLabel: '대표번호',
  representativeLabel: '대표명',
  phoneHint:
    '지역번호로 시작하는 기업 대표번호를 입력해 주세요. 담당자 휴대전화 번호는 [상대 담당자]에 등록해 주세요.',
  representativeHint: '기업 대표 이름을 입력해 주세요. 숫자와 이메일은 입력할 수 없습니다.',
  clearHint: '빈칸으로 저장하면 기존 값이 삭제됩니다. 삭제한 값은 자동으로 복원되지 않습니다.',
  save: '저장',
  cancel: '취소',
  saveFailed: '저장하지 못했습니다.',
  none: '없음',
} as const;

/** #980 대표번호·대표명 출처. */
export const companySourceTexts = {
  phone: {
    HOMEPAGE: '홈페이지',
    CSV: '공장현황 자료',
    FACTORYON: '팩토리온 공장조회',
    MANUAL: '담당자 입력',
  },
  representative: { REGISTRY: '공장등록 조회', MANUAL: '담당자 입력' },
} as const;

/** #980 가린 번호를 여는 확인 문구. 서버 계약 문장과 같다. */
export const revealTexts = {
  acknowledge: '이 번호는 영업 목적으로만 쓰고 밖으로 옮기지 않겠습니다. 열람 기록이 남습니다.',
  open: '보기',
  openNote: '연락처 열람',
  confirm: '확인하고 보기',
  cancel: '취소',
  hideAgain: '다시 가리기',
  failed: '열지 못했습니다.',
} as const;

/**
 * #996(PM 결정 2026-11-29) 기업 상세 새 구성: 머리(이름 크게 + 품목 줄) · 요약 줄 · 담당자 의견 칸 · 한눈에 핵심 줄.
 * 한눈에 핵심 줄은 저장된 값에서 프로그램이 골라 붙인다(AI 호출 없음, 새 응답 칸 없음).
 */
export const detailCompose = {
  /** 머리: 이름 아래 작은 줄 "품목 탄소강·합금강 육각볼트·스터드 전기아연도금". */
  itemLabel: '품목',
  summary: {
    aria: '회사 요약',
    industry: '산업',
    process: '공정',
    material: '소재',
    location: '위치',
    homepage: '홈페이지',
    fixOpen: '정보 수정',
    fixClose: '정보 수정 닫기',
    fixPanel: '회사 정보 수정',
    /** 고치기 칸의 홈페이지 줄 끝: 홈페이지는 여기서 직접 고치지 않고 머리의 [다시 조사]로 다시 찾는다. */
    homepageHow: '홈페이지를 다시 찾으려면 위의 [AI 재조사]를 누릅니다.',
  },
  opinion: {
    title: '담당자 의견',
    /** 아직 안 골랐을 때 주황 칸 안의 글. 끝의 화살표는 꾸밈으로 따로 그린다. */
    nudge: '선택한 항목이 없습니다. 항목을 선택해 주세요.',
    /** 고른 사람 · 날짜: "영업 담당 · 11/29" */
    by: (name: string, date: string | null) => (date ? `${name} · ${date}` : name),
  },
  glance: {
    hint: '선정 근거 요약',
    fit: '맞는 점',
    feature: '특징',
    check: '확인할 점',
    location: '위치',
    /** 근거 줄에 맞는 점이 없을 때 "거산과 맞는 점"의 확인된 값으로 만든다: "공정 아연도금 확인됨 · 소재 철 통과" */
    fitProcess: (name: string) => `공정 ${name} 확인됨`,
    fitMaterial: (name: string) => `소재 ${name} 통과`,
    /** 확인할 점: 아직 확인 전인 것 낱말 앞에. "확인 전: 공정 · 소재 · 근거 부족" */
    checkWords: (words: string) => `확인 전: ${words}`,
    /** 줄 끝 링크: "소재 근거" (뒤에 ↓). 누르면 아래 "왜 이 회사인가"의 그 줄로 간다. */
    evidenceLink: (label: string) => `${label} 근거`,
    /** 갈래마다 앞 3줄까지 보이고 나머지는 이 단추로 편다: "더 보기 2줄" / "접기" */
    more: (hidden: number) => `더 보기 ${hidden}줄`,
    less: '접기',
    evidenceState: '근거 상태',
  },
  why: {
    hint: '위 핵심의 근거 · 줄마다 출처',
  },
} as const;

/** #980 상세 [상대 담당자 연락처]. 담당자가 직접 적은 상대 회사 담당자 번호. */
export const contactPersonsTexts = {
  /** #996(PM 결정 2026-11-29): 칸 제목을 "상대 담당자 연락처" → "담당자 연락처"로. 칸 안의 줄 이름은 personsRow. */
  title: '담당자 연락처',
  /** #996: 담당자 연락처 칸 안의 줄 이름. 회사 대표번호 · 대표명 다음에 온다. */
  mainPhoneRow: '회사 대표번호',
  personsRow: '상대 담당자',
  hint: '거산 담당자가 직접 적은 번호만 둡니다. 가려서 보이고, 확인 문구에 체크해야 열립니다. 외부 AI·엑셀·보고서로 나가지 않습니다.',
  viewerHidden: '보기 전용 계정은 상대 담당자 연락처를 볼 수 없습니다.',
  pickStaffFirst: '연락처를 열람하려면 담당자를 선택해 주세요.',
  empty: '등록된 상대 담당자 연락처가 없습니다.',
  add: '연락처 추가',
  edit: '수정',
  remove: '삭제',
  keep: '1년 더 보관',
  nameLabel: '이름',
  roleLabel: '부서·직함',
  phoneLabel: '번호',
  namePlaceholder: '예: 김철수',
  rolePlaceholder: '예: 구매팀 과장',
  phonePlaceholder: '예: 010-1234-5678',
  save: '저장',
  cancel: '취소',
  removeConfirm: '연락처를 삭제하시겠습니까? 삭제한 연락처는 복구할 수 없습니다.',
  /** "보관 2027-11-28까지" */
  retainUntil: (day: string) => `보관 ${day}까지`,
  retentionDue: '보관 기한이 다가왔습니다. 삭제하거나 1년 더 보관해 주세요.',
  loadFailed: '상대 담당자 연락처를 불러오지 못했습니다.',
  saveFailed: '저장하지 못했습니다.',
  editNeedsReveal: '연락처를 수정하려면 먼저 번호를 열람해 주세요.',
} as const;

/** #803 상세 작은 지도. */
export const detailMiniMap = {
  openLabel: '네이버 지도에서 크게 보기 (새 창)',
} as const;

/** #803 "한눈에" 그림 줄. */
export const glanceVisual = {
  /** 근거 상태 막대 옆 글: "점수 근거 7/8항목" */
  evidenceBar: (withEvidence: number, total: number) => `점수 근거 ${withEvidence}/${total}항목`,
  /** 거리 그림 양 끝 이름. */
  hq: '거산',
  company: '이 회사',
} as const;

/**
 * 추천 목록 머리의 공정·지역·산업 선택란과 카드 꼬리표(#210, 결정 2026-11-03 밤).
 * 공정은 탭에서 선택란으로 바뀌었다(#361, 2026-11-06 PM 결정).
 * 공정을 고르기 전에는 "전체(공정별로 묶음)"로 공정별 묶음을 본다(#383, 2026-11-07 PM 결정; #368의 빈 목록을 바꿈).
 */
export const listFilters = {
  processLabel: '공정',
  regionLabel: '지역',
  industryLabel: '산업',
  all: '전체',
  /** 공정 선택란 맨 위(#383). 고르면 공정마다 따로 불러 공정별 묶음으로 보인다. */
  processGrouped: '전체(공정별로 묶음)',
  /** 묶음 머리(#383). "아연도금(전기아연도금) · 천안 인근 · 자동차 부품 · 9곳"처럼 고른 조건 이름을 사이에 끼운다. */
  groupTitle: (processName: string, conditions: string[], count: number) =>
    [processName, ...conditions, `${count}곳`].join(' · '),
  /** 묶음 보기일 때 전체 곳 수 줄 뒤에 붙이는 말(#383). */
  groupedNote: '공정별로 묶어 보는 중',
  /** 전체 보기(#516)일 때 전체 곳 수 줄 뒤에 붙이는 말. 공정이 섞여 순위 번호는 보이지 않는다. */
  flatNote: '공정 상관없이 한 줄로 보는 중 · 순위 번호 없음',
  /** 한 공정이 묶음 상한(50곳)을 넘을 때 묶음 끝의 링크(#383). 그 공정 하나를 고른 보기로 간다. */
  onlyThisProcess: '이 공정만 보기',
  /**
   * 한 공정이 다 실리지 않았을 때 묶음 끝의 안내(#719). 뒤에 "— 이 공정만 보기" 링크가 붙는다.
   * 예: "이 공정은 150곳 가운데 50곳만 보입니다. 나머지: 홈페이지 없음 99곳 · 끝난 회사 1곳"
   * rest는 안 보인 묶음 이름과 곳 수("홈페이지 없음 99곳")이고, 비어 있으면 "나머지"를 적지 않는다.
   */
  groupTruncated: (total: number, shown: number, rest: readonly string[]) =>
    `이 공정은 ${total}곳 가운데 ${shown}곳만 보입니다.${rest.length > 0 ? ` 나머지: ${rest.join(' · ')}` : ''}`,
  /** "천안 인근 8", "크롬 도금 0" */
  option: (name: string, count: number) => `${name} ${count}`,
  /** 조건을 걸었는데 0건일 때. */
  filteredEmpty: '조건에 맞는 후보가 없습니다. 지역·산업·거리 조건을 ‘전체’로 변경해 주세요.',
  /** 대시보드 건수로 넘어와 걸러진 목록이 비었을 때. */
  noMatch: '이 조건에 맞는 후보가 없습니다.',
  /** 고른 공정에 회사가 한 곳도 없을 때(#361). */
  processEmpty: '이 공정의 후보가 아직 없습니다. 후보 찾기로 회사를 찾으면 여기에 나타납니다',
  regionUnknown: '지역 미확인',
  industryUnknown: '산업 미확정',
  /** 거리 범위 선택란(#666). 선택지는 서버 설정(`/config/ui` distanceFilterPresetsKm). */
  distanceLabel: '거리',
  distanceWithin: (km: number) => `${km}km 이내`,
  /** 카드 꼬리표(#666): 거산 본사에서 직선거리. 미확인이면 꼬리표를 보이지 않는다. */
  cardDistance: (km: number) => `거산에서 ${km}km`,
} as const;

/**
 * 추천 목록 머리의 회사 이름 검색 칸과 정렬(#361, 2026-11-06 PM 결정).
 * 검색 칸 이름·자리 글자·단추는 대시보드 검색 칸과 뜻이 같아 같은 말을 쓴다.
 */
export const listSearch = {
  label: dashboardTexts.searchLabel,
  placeholder: dashboardTexts.searchPlaceholder,
  button: dashboardTexts.searchButton,
  /** 검색 중일 때 결과 위에 검색어와 함께 보인다. 검색은 고른 공정·지역·산업과 상관없이 전체 후보에서 한다. */
  resultTitle: '전체 후보에서 찾은 결과',
  clear: '검색어 지우기',
  /** 검색했는데 0곳일 때. */
  empty: '이 이름으로 찾은 후보가 없습니다',
  sortLabel: '정렬',
  sortRank: '추천 순',
  /** 최근 들어온 순(#516): 들어온 시각이 최신인 회사가 위, 사례 파일 회사는 아래. */
  sortRecent: '등록일 최신순',
  /** 가까운 순(#666): 거산 본사에서 가까운 회사가 위, 거리 미확인은 맨 아래. */
  sortDistance: '가까운 순',
  /** 정렬 줄 마지막 단추(#516, PM 지시 2026-11-09): 공정별 묶음을 풀고 모든 회사를 한 줄로 본다. 다시 누르면 묶음 보기. */
  viewAll: '전체 보기',
} as const;

/**
 * 추천 목록 머리의 "관심 기업" 보기(#357, 2026-11-06 PM 결정)와, 대시보드 칸을 누르고 넘어온 목록의 이름 줄.
 * 칸 이름 자체는 대시보드와 같은 말(`dashboardTexts.countNames`)을 쓴다.
 */
export const bookmarkList = {
  title: '관심 기업',
  showOnly: '관심 기업만 보기',
  opinionGroupLabel: '검토 의견 필터',
  /**
   * 거르기 단추 네 개. "기타"는 의견을 아직 고르지 않은 회사만 나온다(이미 접촉 중인 회사도 포함).
   * 제외로 저장한 회사는 관심 기업에서 빠지므로(#536) "제외한 회사" 보기에서 본다.
   */
  opinionFilters: {
    ALL: '전체 보기',
    WORTH_REVIEW: '영업 대상',
    NEED_CHECK: '검토 중',
    NONE: '기타',
  },
  /**
   * (#981) 관심 기업 화면 맨 위 띠. 예: "의견을 아직 안 고른 관심 기업 3곳".
   * 세는 기준은 영업 홈 "의견 전" 칸과 같다(관심 + 의견 없음 + 영업 단계 전).
   */
  noOpinionStrip: (count: number) => `검토 의견 미입력 관심 기업 ${count}곳`,
  noOpinionShowOnly: '검토 의견 미입력 기업만 보기',
  /** 관심 기업 보기인데 관심으로 고른 회사가 하나도 없을 때. */
  empty: '등록된 관심 기업이 없습니다. 기업 카드에서 [관심]을 선택해 등록할 수 있습니다.',
  filterPrefix: '거른 조건',
  /** 주소의 조건 값이 영업 홈 칸 이름표에 없을 때 대신 보이는 말. */
  filterUnknown: '영업 홈에서 선택한 조건',
  clearFilter: '필터 해제',
  /** 평소 목록 머리(#675): 관심으로 고른 회사는 목록에서 빠져 있다. 누르면 관심 기업 보기로 간다. 예: "관심 기업 3곳" */
  countLink: (count: number) => `관심 기업 ${count}곳`,
  /** 평소 목록 머리의 스위치(#675). 켜면 관심으로 고른 회사도 섞어 보인다. */
  withBookmarked: '관심 기업도 함께 보기',
  /** 평소 목록에서 [관심]을 눌러 그 카드가 목록에서 빠졌을 때의 안내와 링크. */
  /**
   * 평소 목록이 빈 까닭이 "관심 기업으로 모두 옮겨서"일 때(#787). 후보가 없다는 말 대신 빠진 수와 스위치를 알린다.
   * 예: "관심 기업으로 옮긴 18곳은 이 목록에서 빠져 있습니다. 위의 [관심 기업도 함께 보기]를 켜면 함께 보입니다."
   */
  emptyAllBookmarked: (count: number) =>
    `관심 기업으로 등록한 ${count}곳은 이 목록에서 제외됩니다. [관심 기업도 함께 보기]를 선택하면 포함됩니다.`,
  /** (#981) 옮긴 뒤 의견 고르기까지 이어지게 알린다. 링크는 관심 기업 화면의 "의견 전" 보기로 간다. */
  moved: '관심 기업으로 등록했습니다. 검토 의견을 선택해 주세요.',
  movedLink: '관심 기업 검토 의견 입력',
} as const;

/** 추천 목록 머리의 "제외한 회사" 보기(#536, 2026-11-10 PM 결정). 제외로 저장한 회사만 모아 본다. */
export const excludedList = {
  showOnly: '제외한 회사 보기',
  title: '제외한 회사',
  hint: '제외로 저장한 회사입니다. 검토 의견을 바꾸면 관심 기업으로 돌아갑니다',
  empty: '제외로 저장한 회사가 없습니다',
} as const;

/**
 * [거래처 후보 › 맨 위 "먼저 볼 후보"] 추천 순 맨 위 회사 3곳 카드(#972에서 영업 홈에 생겼고,
 * #1027 PM 결정 2026-11-30으로 거래처 후보 화면 맨 위로 옮겼다). 아래 목록에서 고른 조건과 상관없이 같은 3곳이다.
 */
export const listTop = {
  title: '우선 검토 후보',
  /** 제목 옆 풀이. "거래처 후보 추천 순 맨 위 3곳" */
  hint: (n: number) => `추천 순위 상위 ${n}곳`,
  /** 카드 번호. "01" */
  number: (n: number) => String(n).padStart(2, '0'),
} as const;

/**
 * #972 거래처 후보 표 줄과 관심 기업 세 칸 줄(PM이 고른 시안, 2026-11-27).
 * 열 머리는 묶음마다 한 줄 보인다. 좁은 화면에서는 열 머리를 숨기고 칸 안 작은 이름표가 대신 보인다.
 */
export const listTable = {
  columns: {
    company: '기업',
    region: '지역',
    reason: '추천 이유 · 검토사항',
    score: '점수',
    /** (#981) 셋째 열: 적합도 · 점수(숫자만) · 관심 별, 그 아래 의견 고르기. */
    actions: '적합도 · 점수 · 관심 · 의견',
  },
  /** (#987) 줄 안의 이름표: "추천 근거"와 "고른 이유"를 이 한 말로 통일했다(거래처 후보 · 관심 기업 줄). */
  reasonLabel: '추천 이유',
  /** (#987) 거래처 후보 줄 첫 칸, 회사 이름 아래 줄들의 이름표. #1003부터 관심 기업 줄도 같은 이름표를 쓴다. */
  facts: { item: '품목', industry: '산업', region: '지역' },
  /** 좁은 화면과 화면 낭독기용 칸 이름. */
  scoreLabel: '점수',
  tagsLabel: '꼬리표',
  /**
   * (#1010, PM이 고른 시안 "4-수정안 3" 2026-11-29) 관심 기업 줄에서 의견이 "영업 대상"인 회사(진행 중):
   * 회사 이름 옆 꼬리표, 점수 자리의 작은 영업 단계 칸(낭독용 글), 그 아래 세부 단계 한 줄.
   */
  progressTag: '진행 중',
  /** "영업 단계 접촉 (4단계 중 2단계)" */
  stageStepsAria: (label: string, at: number, total: number) =>
    `영업 단계 ${label} (${total}단계 중 ${at}단계)`,
  /** 보류 · 거절은 네 칸 밖이다. "영업 단계 보류" */
  stageStepsOutside: (label: string) => `영업 단계 ${label}`,
  /** "└ 수요 확인"(#1028, 예전 "세부 · 수요 확인"). 위 단계 칸에서 이어진다는 표시만. */
  subStep: (label: string) => `└ ${label}`,
  /** 세부 단계 줄을 읽어 줄 때. "세부 단계 수요 확인" */
  subStepAria: (label: string) => `세부 단계 ${label}`,
  /**
   * 관심 기업 줄 오른쪽. "다음 일정 12/1 · 전화"(할 일 글이 없으면 날짜만).
   * 지난 일정은 영업 홈과 같은 말("지난 일정 11/21", dashboardTexts.tableOverdue)을 쓴다.
   */
  nextSchedule: (day: string, note: string | null) =>
    note ? `다음 일정 ${day} · ${note}` : `다음 일정 ${day}`,
  /** (#976) 관심 기업 줄 오른쪽 연보라 칸의 이름(화면 낭독기용). */
  contactBoxLabel: '접촉 요약과 다음 일정',
  /**
   * (#976) 접촉 요약의 앞 조각. "접촉 2회 (전화 1 · 메일 1)".
   * 방법별 글자는 회사별 보고서와 같은 말(reportView.sales.contactParts)을 받는다.
   */
  contactTotal: (total: number, parts: string) =>
    [`접촉 ${total}회`, parts].filter(Boolean).join(' '),
  /** (#976) 접촉 요약의 뒤 조각. "마지막 접촉 11/3" — 화면이 앞 조각과 " · "로 잇는다. */
  contactLast: (day: string) => `마지막 접촉 ${day}`,
  contactNone: '접촉 기록 없음',
  nextScheduleNone: '다음 일정 없음',
} as const;

/** 후보 찾기 화면(#316, 결정 2026-11-05 · #516 2026-11-09): 목록 머리 수집 요약과 카드의 고른 이유·점수 전·들어온 날짜. */
/**
 * #948 [거래처 후보 › 새 후보 발굴 패널 › 맨 위] "이름으로 회사 넣기"(PM 결정 2026-11-26).
 * 거산이 이미 진행 중인 회사를 이름으로 찾아 AI 고르기 없이 바로 관심 기업으로 넣는다.
 */
export const companyAdd = {
  title: '기업명으로 등록',
  hint: '기업 검색·등록은 무료입니다. 자동 조사 시 AI 비용이 발생할 수 있습니다.',
  nameLabel: '회사 이름',
  namePlaceholder: '예: 대성금속',
  search: '찾기',
  searching: '찾는 중…',
  nameTooShort: '두 글자 이상 입력해 주세요',
  existingTitle: '이미 목록에 있는 회사',
  existingBookmarked: '관심 기업',
  open: '열기',
  factoriesTitle: '공장 자료에서 찾은 회사',
  factoriesEmpty: '공장 자료에서 이 이름을 찾지 못했습니다.',
  truncated: '더 있습니다. 이름을 더 길게 적어 주세요.',
  alreadyListed: '목록에 있음',
  /** 고른 줄 끝 표시. 고른 줄은 강조 연한 바탕 + 강조 글자로 보인다(#972 선택 단추 모양). */
  picked: '✓ 선택됨',
  manualOption: (name: string) => `공장 자료에 등록 정보 없음 · "${name}" 기업명으로 직접 등록`,
  addressLabel: '주소(선택)',
  addressPlaceholder: '예: 충남 천안시 서북구 …',
  homepageLabel: '홈페이지 주소(선택)',
  homepagePlaceholder: 'https://',
  homepageHint:
    '주소를 입력하면 해당 홈페이지를 바로 조사합니다. 주소는 담당자 확인으로 표시됩니다.',
  contactWarning: '전화번호와 이메일은 기업 상세의 영업 메모에 입력해 주세요.',
  submit: '관심 기업으로 등록',
  submitting: '등록 중…',
  pickFirst: '등록할 기업을 선택해 주세요.',
  added: '관심 기업으로 등록했습니다.',
  alreadyThere: '기존 기업을 관심 기업으로 등록했습니다.',
  researchStarted: '홈페이지 조사가 곧 시작됩니다.',
  researchNotStarted:
    '자동 조사가 비활성화되었거나 일일 한도에 도달했습니다. 기업 상세에서 [AI로 조사]를 선택해 주세요.',
  openDetail: '상세 열기',
  failed: (message: string) => `등록하지 못했습니다 (${message})`,
  excluded: '제외 상태인 기업입니다. 검토 의견을 변경한 뒤 다시 등록해 주세요.',
  lookupFailed: '찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
  virtualNote: '가상·거산 실제 사양 아님',
};

export const candidateSearch = {
  /** #932 "기존 고객과 닮은 조건" 줄(확장 기능, 켰을 때만 보임). */
  customerLikeTitle: (total: number) => `기존 고객과 유사한 조건(기존 고객 ${total}곳 기준)`,
  customerLikeItem: (label: string, count: number) => `${label} ${count}곳`,
  customerLikeRegions: (names: string[]) => `주로 ${names.join('·')}`,
  customerLikeApply: '적용',
  customerLikeApplied:
    '기존 고객과 유사한 공정·산업 조건을 적용했습니다. [발굴 시작]을 선택해 주세요.',
  customerLikeHint:
    '기존 고객 수를 기준으로 제시한 조건입니다. 평가 점수와 순위에는 영향이 없습니다.',
  customerLikeVirtual: '가상·거산 실제 사양 아님',
  /** 점수가 아직 없는 찾은 회사. 서버 점수 글자("--") 대신 보인다. */
  beforeScore: '평가 전',
  /**
   * 카드 "점수 전" 옆 조사 상태(#596): RUNNING이면 "조사 중", NOT_TRIED면 "조사 전 · 생산품으로만 판단"(#744),
   * 나머지는 모두 "조사 중단".
   */
  researchRunning: '조사 중',
  researchStopped: '조사 중단',
  /**
   * #744(PM 결정 2026-11-14): 아직 조사하지 않은 회사(서버 NOT_TRIED). 자동 조사 대기 줄에서 차례를 기다리거나
   * 적합도 하라서 자동 조사를 하지 않는 회사다. AI가 생산품 한 줄로만 고른 상태라는 뜻. 카드·상세 머리에 같은 글자.
   */
  researchNotYet: '홈페이지 조사 전 · 생산품 기준',
  /** 상세 점수 줄 옆 "조사 중단 · 이유"의 이유(#596). 서버 researchState 코드 → 쉬운 말. */
  researchStopReason: {
    NO_SCORE_EVIDENCE: '점수 근거 없음',
    NOT_FOUND: '공식 홈페이지 미확인',
    READ_FAILED: '홈페이지 읽기 실패',
    NOT_TRIED: '조사 미실시',
    /** #690: 관심으로 저절로 도는 조사가 하루 금액 설정 때문에 돌지 않았다. [다시 조사]로 돌릴 수 있다. */
    LIMIT_SKIPPED: '자동 조사 한도 도달',
  } as Record<string, string>,
  /** 들어온 날짜 꼬리표(#516): "11/9 들어옴". 회차가 아니라 날짜 기준이라 다시 돌려도 바뀌지 않는다. */
  ingestedOn: (date: string) => `${date} 등록`,
  /** 머리 수집 요약 줄(상태별). 건수를 모르는 칸은 뺀다. */
  /** #825: 접힌 [＋ 새 후보 찾기] 칸과 같은 이름(#798). 옛 이름 "영업 후보 더하기"는 쓰지 않는다. */
  summaryTitle: '최근 후보 발굴',
  running: '후보를 발굴하고 있습니다.',
  failed: '자료와 설정을 확인해 주세요',
  /** #825: 지난 회차 실패는 날짜를 앞에 붙여 지난 일로 읽히게 한다. 예: "11/14 찾기 실패 · 자료와 설정을 확인해 주세요" */
  failedOn: (day: string | null, reason: string) =>
    day ? `${day} 발굴 실패 · ${reason}` : `발굴 실패 · ${reason}`,
  /**
   * 한도 등으로 건너뛴 일(#442). 문장은 약속 C1에 정해진 그대로다(웹 검색 #313, 단지 조회 #323).
   * 대응표에 없는 코드(DISABLED처럼 꺼 둔 것, 모르는 코드)는 안내하지 않는다.
   */
  webSkipped: {
    DAILY_LIMIT: '오늘 웹 검색 한도 도달',
  },
  complexListSkipped: {
    DAILY_LIMIT: '산단공 조회 미완료 · 공장 목록 파일로 검색',
    SOURCE_ERROR: '산단공 조회 미완료 · 공장 목록 파일로 검색',
  },
  scanned: (n: number) => `검토한 공장 ${n.toLocaleString('ko-KR')}곳`,
  picked: (n: number) => `선정된 공장 ${n.toLocaleString('ko-KR')}곳`,
  researched: (done: number, total: number) => `조사 ${done}/${total}`,
  mergeCandidates: (n: number) => `확인 필요 ${n}곳`,
  /**
   * 조건 칸(#316): 담당자가 오른쪽 패널에서 공정·지역·산업을 고르고 [발굴 시작 💰]을 누른다.
   * 말 구분(#549 ③): AI가 판단만 한 것은 "공장", 목록에 들어와 조사된 것은 "영업 후보". 💰 = 돈이 드는 단추.
   */
  formTitle: '영업 후보로 더할 공장 조건',
  processLabel: '공정',
  processHint: '공정을 하나 이상 선택해 주세요.',
  regionLabel: '지역',
  regionHint: '지역을 선택하지 않으면 설정된 전체 지역을 검색합니다.',
  industryLabel: '산업',
  industryHint: '산업을 선택하지 않으면 전체 산업을 검색합니다.',
  fetchButton: '발굴 시작',
  fetching: '발굴 중',
  pickStaffFirst: '후보를 발굴하려면 담당자를 선택해 주세요.',
  started: '후보 발굴을 시작했습니다. 아래에서 진행 상태를 확인할 수 있습니다.',
  alreadyRunning: '후보 발굴이 진행 중입니다. 완료된 뒤 다시 시도해 주세요.',
  sourceFailed: '공개 자료를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요',
  invalidCondition: '선택한 조건을 확인한 뒤 다시 시도해 주세요.',
  startFailed: '새 후보 찾기를 시작하지 못했습니다',
  /**
   * 맞는 공장 수 줄(#549 ①, 약속 C1 `GET /ingest/preview`). 조건을 고르면 서버가 저장된 AI 판단만 세서
   * 바로 보인다(외부 호출 없음, 0원). 예: "맞는 공장 1,518곳 (상 134 · 중 1,382 · 하 2) · 영업 후보로 들어온 곳 100곳"
   */
  previewMatched: (n: number) => `조건에 맞는 공장 ${n.toLocaleString('ko-KR')}곳`,
  previewFits: (high: number, medium: number, low: number) =>
    `(상 ${high.toLocaleString('ko-KR')} · 중 ${medium.toLocaleString('ko-KR')} · 하 ${low.toLocaleString('ko-KR')})`,
  previewRegistered: (n: number) => `이미 후보로 등록된 공장 ${n.toLocaleString('ko-KR')}곳`,
  previewAddableHigh: (n: number) => `미등록 공장 ${n.toLocaleString('ko-KR')}곳(적합도 상)`,
  /** 고른 지역에 AI가 아직 판단하지 않은 공장이 있을 때(#549 ②). 예: "아직 AI 판단 전 17,358곳 · 판단에 약 $34.72" */
  previewUnjudged: (n: number, judgeUsd: number) =>
    `아직 AI 판단 전 ${n.toLocaleString('ko-KR')}곳 · 판단에 약 ${usdText(judgeUsd)}`,
  /** 누르기 전 확인 줄의 예상 금액(#549 ②). 예: "예상 약 $2.00" */
  previewEstimate: (totalUsd: number) => `예상 약 ${usdText(totalUsd)}`,
  /**
   * 한도를 넘어 단추를 잠글 때(#549 ②, 문장은 약속 C1 그대로).
   * 예: "이번 달 남은 금액으로 약 8,400곳까지 판단할 수 있습니다 · 시·군을 골라 나눠 진행해 주세요"
   */
  previewBlocked: (judgeableRows: number) =>
    `이번 달 남은 금액으로 약 ${judgeableRows.toLocaleString('ko-KR')}곳까지 판단할 수 있습니다 · 시·군을 골라 나눠 진행해 주세요`,
  /** 서버가 한도 초과로 거부했을 때(422 INGEST_OVER_BUDGET). 서버 문장 두 개를 이어 보인다. */
  overBudget: (message: string, nextAction: string) => `${message} · ${nextAction}`,
  /** 머리 수집 요약의 끝 줄(#549). 예: "20곳을 더했습니다 · 실제 $0.74" */
  addedWithCost: (n: number, actualUsd: number) =>
    `${n.toLocaleString('ko-KR')}곳을 더했습니다 · 실제 ${usdText(actualUsd)}`,
  previewAdd: (n: number) =>
    `발굴을 시작하면 최대 ${n.toLocaleString('ko-KR')}곳이 영업 후보로 등록됩니다.`,
  previewNothingToAdd: '추가 등록할 공장이 없습니다.',
  previewFree: '검색 조건을 변경해도 비용이 발생하지 않습니다.',
  previewLoading: '조건에 맞는 공장 수를 집계하는 중입니다.',
  previewFailed: '맞는 공장 수를 불러오지 못했습니다',
} as const;

/**
 * 돈이 드는 단추(💰) 옆에 보이는 이번 달 AI 사용액(#549 ③). 서버의 월 합을 그대로 보인다.
 * 예: "이번 달 AI 사용 $3.20 / $20.00"
 */
export const monthSpend = {
  used: (usedUsd: number, limitUsd: number) =>
    `이번 달 AI 사용 ${usdText(usedUsd)} / ${usdText(limitUsd)}`,
  failed: '이번 달 AI 사용액을 불러오지 못했습니다',
} as const;

/** 상세 머리 "기업 요약"(#210): 조사일·한 줄·특징·대표번호와 홈페이지 상태 띠. */
/**
 * 상세 맨 위 "이 회사 한눈에"(#563): ① 홈페이지 ② 한두 줄 소개 ③ 왜 이 회사인지·적합도.
 * 모두 이미 저장된 값이라 새 AI 호출이 없다. 값이 없으면 그다음 근거로 대신한다.
 */
export const companyGlance = {
  title: '기업 개요',
  homepage: '홈페이지',
  /** 공식 홈페이지가 없을 때 대신 보이는 링크 이름. */
  searchPage: '검색에서 찾은 페이지',
  evidencePage: '근거가 나온 페이지',
  noHomepage: '홈페이지를 찾지 못했습니다',
  needsConfirm: '확인 필요',
  /** #511: 공식 홈페이지 대신 찾은 공개 페이지. 홈페이지 줄 아래에 "확인 필요 · (이 글) · 확신도 0.3"으로 보인다. */
  unofficialPage: {
    BLOG: '공식 홈페이지 미확인 · 기업 블로그',
    SNS: '공식 홈페이지 미확인 · 기업 SNS',
    SHOP: '공식 홈페이지 미확인 · 기업 쇼핑몰',
    PUBLIC_PAGE: '공식 홈페이지 미확인 · 공공기관 기업 소개',
  },
  confidence: (value: number) => `확신도 ${value.toFixed(1)}`,
  intro: '소개',
  /** 조사한 한 줄 소개가 없을 때: 공장 자료의 생산품·업종으로 만든 줄. */
  factoryBasis: '공장 자료 기준',
  produces: (item: string) => `${item} 생산`,
  why: '왜 이 회사',
  aiJudgment: 'AI 판단',
  fit: { HIGH: '적합도 상', MEDIUM: '적합도 중', LOW: '적합도 하' },
  /** #793: 처음 적합도를 짧게 보일 때. */
  fitShort: { HIGH: '상', MEDIUM: '중', LOW: '하' },
  /** #793 근거 상태 줄: "적합도 상 (홈페이지 기준 · 처음엔 생산품 기준 중)", 같으면 "적합도 상 (홈페이지 기준)". */
  fitFromHomepage: (fit: string, previous: string | null) =>
    previous ? `${fit} (홈페이지 기준 · 처음엔 생산품 기준 ${previous})` : `${fit} (홈페이지 기준)`,
  /** #793 홈페이지 줄: 조사가 홈페이지를 닫힌 것으로 봤을 때. */
  homepageClosed: (reason: string) => `홈페이지가 닫혀 있습니다(${reason})`,
} as const;

/** 팩토리온 공장조회에서 붙인 공장 등록 정보(#573). 종업원 수는 실제와 많이 달라 화면에 보이지 않는다(#635). */
export const factoryProfileLabels = {
  row: '공장 정보',
  /** 공장 등록 업종명(#617). AI 추정이 아니라 등록 자료에 적힌 사실이다. */
  industry: (value: string) => `업종 ${value}`,
  rawMaterials: (value: string) => `원자재 ${value}`,
  /** 줄 끝 흐린 글자(출처 표시, #583): "한국산업단지공단 팩토리온 11/11 기준, 가공" */
  basis: (date: string) => `한국산업단지공단 팩토리온 ${date} 기준, 가공`,
} as const;

export const companySummary = {
  title: '회사 소개',
  /** "조사 11/5 (3일 전)" */
  researched: (date: string, ago: string) => `조사 ${date} (${ago})`,
  /** 사례 파일로만 만든 요약(AI 조사 전). */
  caseFileBasis: '사례 파일 기준',
  stale: '오래됨',
  /** #677: 조사한 지 한 달(설정)이 지난 관심 회사의 "한눈에" 근거 상태 줄 꼬리표. */
  suggestAgainTag: '다시 조사할 때',
  aiSuggestion: 'AI 제안',
  summaryLine: '한 줄',
  highlights: '특징',
  /** "거산에서 12.3km" */
  distance: (km: number) => `거산에서 ${km}km`,
  mainPhone: '대표',
  phoneSource: '출처',
  phoneSourceHomepage: '홈페이지',
  phoneSourceCsv: '공장현황 자료',
  phoneUnconfirmed: '담당자 확인 전',
  /** "담당자 확인 11/5 영업 담당" */
  phoneConfirmed: (date: string, name: string) => `담당자 확인 ${date} ${name}`,
  phoneConfirmButton: '맞음',
  phoneConfirmFailed: '대표번호를 확인하지 못했습니다.',
  phoneStale: '연락처가 변경되었습니다. 기업 상세를 새로고침한 뒤 다시 시도해 주세요.',
  pickStaffFirst: '대표번호를 확인 처리하려면 담당자를 선택해 주세요.',
  reload: '새로 불러오기',
  bandNeedsConfirmation: '홈페이지 확인 필요',
  bandNotFound: '공식 홈페이지 미확인',
  /** 오늘 기준 며칠 전. */
  today: '오늘',
  daysAgo: (days: number) => `${days}일 전`,
} as const;

/**
 * 상세 머리 홈페이지 줄(#210, 서버 #304): [맞음]·[고치기]·[다시 조사]와 본문 붙여넣기 칸.
 * 실패 문구는 서버가 주는 message·nextAction을 그대로 보이므로 여기에는 모양에 쓰는 말만 둔다.
 */
export const homepageControls = {
  confirmButton: '주소 확인',
  editButton: '수정',
  /** 홈페이지 주소가 아직 없을 때 [고치기] 자리에 보이는 단추. */
  addButton: '주소 등록',
  rerunButton: 'AI 재조사',
  /** #677: 조사한 지 한 달(설정)이 지난 관심 회사. [다시 조사] 단추 옆에 보인다. 저절로 조사하지 않는다. */
  suggestAgain: (days: number) =>
    `마지막 조사 후 ${days}일이 경과했습니다. 정보가 변경되었을 수 있습니다.`,
  urlLabel: '홈페이지 주소',
  urlPlaceholder: 'https://',
  runWithUrl: '이 주소로 조사',
  cancel: '취소',
  invalidUrl: '홈페이지 주소는 http:// 또는 https:// 로 시작해야 합니다.',
  pasteLabel: '공개 본문 붙여넣기',
  pastePlaceholder: '홈페이지에 공개된 소개 글을 여기에 붙여 넣어 주세요',
  pasteEmpty: '붙여 넣은 내용이 비어 있습니다.',
  runWithPaste: '붙여 넣은 내용으로 조사',
  running: '조사 중입니다. 최대 1분 걸릴 수 있습니다.',
  /** 못 눌러서 잠긴 이유(한도 초과·설정 전). 서버 안내 문구 아래에 작게 보인다. */
  locked: '이 조사는 지금 다시 누를 수 없습니다.',
  pickStaffFirst: '홈페이지 정보를 확인하거나 수정하려면 담당자를 선택해 주세요.',
  /** #719: 서버 설정에서 조사용 AI가 꺼져 있다(`/config/ui` research.aiEnabled false). 단추 옆에 글자로 보인다. */
  aiOff: 'AI 조사 기능이 비활성화되어 있습니다.',
  reload: '새로 불러오기',
  /** 문의 번호(서버 ref). 작게 보인다. */
  ref: (ref: string) => `문의 번호 ${ref}`,
  confirmed: '홈페이지 주소를 맞다고 확인했습니다.',
  /** "근거 3건(확인 필요 1건 포함)·질문 1건 저장, 재평가 완료" */
  researched: (evidence: number, candidates: number, questions: number) =>
    `근거 ${evidence}건${candidates > 0 ? `(확인 필요 ${candidates}건 포함)` : ''}·질문 ${questions}건 저장, 재평가 완료`,
} as const;

/** 상세 머리 거래 관계 줄(#266): 지금 상태 글자, 바꾸는 단추, 안내·오류 문구. */
export const relationControl = {
  title: '거래 관계',
  state: { NEW_CONFIRMED: '거래 없음', EXISTING_CONFIRMED: '거래 중', UNCONFIRMED: '확인 전' },
  /** 지금 상태가 아닌 두 가지로 바꾸는 단추 글자. */
  action: { NEW_CONFIRMED: '거래 없음', EXISTING_CONFIRMED: '거래 중', UNCONFIRMED: '확인 전으로' },
  hint: '바꾸면 이 회사를 다시 평가합니다.',
  pickStaffFirst: '거래 상태를 변경하려면 담당자를 선택해 주세요.',
  saved: '거래 관계를 바꾸고 다시 평가했습니다.',
  saveFailed: '거래 관계를 저장하지 못했습니다.',
  stale: '재평가 결과가 반영되었습니다. 기업 상세를 새로고침한 뒤 다시 시도해 주세요.',
  reload: '새로 불러오기',
} as const;

/** 확인 질문 상태(QuestionStatus). */
export const questionStatusLabels: Record<QuestionStatus, string> = {
  WAITING: '대기',
  REQUESTED: '요청됨',
  REPLIED: '회신됨',
  APPLIED: '반영됨',
};

export const questionStatusTone: Record<QuestionStatus, StatusTone> = {
  WAITING: 'wait',
  REQUESTED: 'ask',
  REPLIED: 'ok',
  APPLIED: 'ok',
};

export const questionRows = {
  effectPrefix: '답을 받으면',
} as const;

export const requirementCells = {
  notApplicable: '해당 없음',
} as const;

/** 요구 판정 앞 아이콘 글자(색에만 기대지 않기, 접근성 A3). */
export const checkDisplayIcons: Record<CheckDisplay, string> = {
  PASS: '✔',
  PENDING_BLOCKS: '⏳',
  QUESTION_NEEDED: '?',
  LATER_STAGE: '→',
  EXCLUDED: '✕',
};

export const approvalLine = {
  recheck: '조건이 바뀌어 다시 확인해 주세요',
  eligible: '✔',
  notEligible: '⚠',
} as const;

/** 공정 연결 판정(FilterState)과 적용 소재 쉬운 말. 소재 코드표 밖 코드는 labelFor가 코드 그대로 보인다. */
export const filterStateLabels: Record<FilterState, string> = {
  PASS: '통과',
  PENDING: '확인 대기',
  EXCLUDED: '제외',
};

export const filterStateTone: Record<FilterState, StatusTone> = {
  PASS: 'ok',
  PENDING: 'wait',
  EXCLUDED: 'no',
};

export const materialLabels: Record<string, string> = {
  AL: '알루미늄',
  AL_CASTING: '알루미늄 주물',
  FE: '철',
  CU: '구리',
  SUS: '스테인리스',
  /** #958: 크로메이트 처리 소재(역량 파일). */
  ZN: '아연',
  /** #964: 브로슈어 역량 파일의 아노다이징 소재. */
  MG: '마그네슘',
  TI: '티타늄',
  HF: '하프늄',
  NB: '니오븀',
};

export const processRows = {
  material: '적용 소재',
} as const;

export const evidenceRows = {
  gradePrefix: '출처 등급',
  llmProposed: 'AI 제안',
  homepageNeedsConfirm: '홈페이지 주소 확인이 필요합니다.',
} as const;

/** 거산 값 묶음 이름. */
export const datasetKindLabels: Record<DatasetKind, string> = {
  VIRTUAL_REVIEWED: '가상 검수',
  BROCHURE: '소개서',
  COMPANY_CONFIRMED: '거산 확인 완료',
};

/** 영업 기록·검토사항의 쉬운 말 (약속 C0, C1). */
export const outcomeStatusLabels = {
  NOT_EXECUTED: '미접촉',
  IN_PROGRESS: '접촉',
  SAMPLE_OR_REGISTRATION_APPROVED: '견적·샘플',
  ON_HOLD: '보류',
  WON: '성사',
  LOST: '거절',
} as const;

/** 세부 단계(#607). 큰 단계 안의 단계라 카드는 "접촉 · 수요 확인"처럼 붙여 보인다. */
export const salesStepLabels = {
  NOT_REACHED: '연결 전',
  REACHED: '연결됨',
  DEMAND_CONFIRMED: '수요 확인',
  MATERIAL_QUOTE: '자료·견적',
  VISIT_SAMPLE: '방문·샘플',
} as const;

/** 상세 기록 구역의 꼬리 질문(#607, PM 결정 2026-11-12). 문구는 질문 파일에서 오고 여기는 틀만. */
export const salesQuestionTexts = {
  summaryTitle: '현재 세부 단계',
  /** "수요 확인 (10/22부터)" */
  stepSince: (label: string, since: string | null) =>
    since ? `${label} (${since.slice(5).replace('-', '/')}부터)` : label,
  stepNone: '아직 접촉 없음',
  stepClosed: '보류·성사·거절에는 세부 단계가 없습니다',
  overridden: '담당자 수정',
  known: '지금까지 확인한 사항',
  knownNone: '아직 없음',
  unknown: '미확인 사항',
  questionsTitle: '이번 접촉 확인 사항',
  /** 꼬리 질문 묶음 위 한 줄(#674): 왜 이 질문들이 나오는지. "지금 단계: 수요 확인 — 이 단계의 질문과 모든 단계 공통 질문입니다." */
  stepLine: (label: string) => `지금 단계: ${label} — 이 단계의 질문과 모든 단계 공통 질문입니다.`,
  stepLineFirst: (label: string) =>
    `첫 접촉이라 '${label}' 단계의 질문과 모든 단계 공통 질문이 보입니다.`,
  stepLineDeclined: '접촉 결과가 거절이라 모든 단계 공통 질문만 보입니다.',
  questionsHint: '확인한 항목만 선택해 주세요. 미응답 질문은 다음 접촉에서 다시 표시됩니다.',
  clearAnswer: '선택 해제',
  memoLabel: '한 줄 메모 (선택)',
  memoHint: '질문에 없는 이야기만 짧게 적어 주세요. 이 메모는 외부로 나가지 않습니다.',
  overrideLabel: '세부 단계 수정',
  overrideSave: '단계 수정',
  loadFailed: '추가 확인 질문을 불러오지 못했습니다. 접촉 기록은 그대로 저장할 수 있습니다.',
  /** 마무리 답을 골랐을 때 저장 전 미리 알림(#643). "저장하면 영업 단계가 '거절 · 가격'(으)로 바뀝니다." */
  closePreview: (stage: string) => `저장하면 영업 단계가 '${stage}'(으)로 바뀝니다.`,
  /** "다음 할 일"에서 끝이 아닌 할 일을 고르면 바로 아래에 날짜를 묻는다(#683, PM 결정 2026-11-13). */
  nextDateLabel: '일정 날짜',
  nextDateHint: '선택 항목입니다. 입력한 날짜는 다음 일정으로 등록됩니다.',
  /** "저장하면 다음 일정이 11/20 견적(으)로 잡힙니다." */
  nextDatePreview: (date: string, action: string) =>
    `저장하면 다음 일정이 ${date} ${action}(으)로 잡힙니다.`,
  nextDatePast: '다음 일정은 오늘 또는 이후 날짜를 선택해 주세요.',
  closeNeedsReason: '거절 사유를 선택한 뒤 저장해 주세요.',
  closeOtherNeedsMemo: '기타를 골랐으면 한 줄 메모에 이유를 적어 주세요.',
  /** 한 통화에 보이는 질문 수를 넘은 질문은 접어 둔다(#691). "다음 통화에서 물을 것 3개" + [지금 더 묻기] */
  moreQuestions: (count: number) => `다음 통화에서 물을 것 ${count}개`,
  askMoreNow: '지금 더 묻기',
  /** 날짜를 바로 고르는 줄(#691, PM 결정 2026-11-13): 오늘부터 2주 + 다른 날짜 + [없음]. */
  nextDateToday: '오늘',
  nextDateOther: '다른 날짜',
  nextDateNone: '없음',
  nextDateListLabel: '가까운 날짜',
  /** 펼쳐진 일정 달력(#740, PM 지시 2026-11-14): 달력 하나 + [없음]. 위의 2주·다른 날짜 글자는 더 쓰지 않는다. */
  calendarMonth: (year: number, month: number) => `${year}년 ${month}월`,
  calendarPrev: '이전 달',
  calendarNext: '다음 달',
  /** "고른 날짜: 11/20(금)" */
  calendarPicked: (date: string) => `선택한 날짜  ${date}`,
  calendarPickHint: '달력에서 날짜를 누르세요.',
  /** 요일 한 글자(일요일부터). "11/20(금)" */
  weekdays: ['일', '월', '화', '수', '목', '금', '토'],
  nextDateNonePreview: '다음 일정은 잡지 않습니다.',
  /** "다음 일정은 잡지 않습니다. 지금 일정 11/20 견적은 그대로 둡니다." */
  nextDateNoneKeeps: (date: string, note: string) =>
    `다음 일정은 잡지 않습니다. 지금 일정 ${[date, note].filter((part) => part).join(' ')}은(는) 그대로 둡니다.`,
  /** 접촉 결과가 "거절"이면 바로 묻는 한 번(#691). 고른 대로 "끝 → 거절·보류" 답을 대신 실어 보낸다. */
  declineAsk: '어떻게 할까요?',
  /** 마무리 보기의 쉬운 말(큰 단계 코드로 찾는다). 없으면 질문 파일의 보기 문구를 쓴다. */
  declineCloseLabels: { LOST: '거절 처리' } as Record<string, string>,
  declineContinue: '후속 연락 계속',
  declineUnpicked:
    '후속 조치를 선택하지 않았습니다. 저장해도 영업 단계는 바뀌지 않으며 접촉 기록만 등록됩니다.',
  stepLineDeclinedContinue: '후속 연락을 계속하려면 후속 조치와 일정 날짜를 선택해 주세요.',
  /** 방문일 때 "누가 먼저 연락했나요?" 보기의 다른 말(보기 코드로 찾는다). 없으면 질문 파일의 문구. */
  contactVisitLabels: { OURS: '외근', THEIRS: '내방' } as Record<string, string>,
  /** #847(PM 결정 2026-11-17): 종류 칸에 합친 "누가 먼저 연락했나요?". "전화 · 발신", "대면 · 내방". */
  contactDirectionLabels: {
    CALL: { OURS: '발신', THEIRS: '수신' },
    EMAIL: { OURS: '발신', THEIRS: '수신' },
    VISIT: { OURS: '외근', THEIRS: '내방' },
  } as Record<string, Record<string, string>>,
} as const;

/** 꼬리 질문의 공정·산업 확인(#652): 여러 개를 고르면 그 회사의 공정·산업이 확정된다. */
export const salesChoiceTexts = {
  unknown: '미확인',
  aiTag: 'AI 제안',
  caseFileTag: '사례 파일',
  staffTag: '담당자 확정',
  confirmedTag: '확정됨',
  hint: '여러 항목을 선택할 수 있습니다. AI 제안은 기본으로 선택되지 않습니다.',
  /** #958 부품 소재는 하나만 고른다. */
  materialHint: '하나만 고릅니다. 공정이 정해진 회사면 확정 공정 모두에 이 소재가 저장됩니다.',
  lockedHint: '이미 확정된 공정은 그대로 둡니다.',
  industryMax: (max: number) => `산업군은 ${max}개까지 고를 수 있습니다.`,
  /** "저장하면 이 회사의 공정이 '아연도금'(으)로 확정되고 다른 AI 제안 4개는 빠집니다." */
  processPreview: (names: string, dropped: number) =>
    dropped > 0
      ? `저장하면 이 회사의 공정이 '${names}'(으)로 확정되고 다른 AI 제안 ${dropped}개는 제외됩니다.`
      : `저장하면 이 회사의 공정이 '${names}'(으)로 확정됩니다.`,
  industryPreview: (names: string) => `저장하면 이 회사의 산업이 '${names}'(으)로 확정됩니다.`,
  unknownPreview: '‘미확인’을 선택하면 기존 값이 유지되며, 다음 접촉에서 다시 확인합니다.',
  /** 이미 확정된 값이 있는 회사에서만 보이는 보기. 고르고 저장하면 확정된 값이 답이 된다. */
  keep: '지금 확정된 것이 맞음',
  keepProcessHint: (dropped: number) =>
    dropped > 0
      ? `확정된 공정이 맞으면 '지금 확정된 것이 맞음'을 선택해 저장해 주세요. 남은 AI 제안 ${dropped}개는 제외됩니다.`
      : `확정된 공정이 맞으면 '지금 확정된 것이 맞음'을 선택해 저장해 주세요.`,
  keepIndustryHint: `확정된 산업이 맞으면 '지금 확정된 것이 맞음'을 선택해 저장해 주세요.`,
  keepProcessPreview: (names: string, dropped: number) =>
    dropped > 0
      ? `저장하면 확정된 공정 '${names}'이(가) 맞는 것으로 남고 남은 AI 제안 ${dropped}개는 제외됩니다.`
      : `저장하면 확정된 공정 '${names}'이(가) 맞는 것으로 남습니다.`,
  keepIndustryPreview: (names: string) =>
    `저장하면 확정된 산업 '${names}'이(가) 맞는 것으로 남습니다.`,
  /**
   * 이미 확인된 값이 있는 질문의 한 줄(#719, PM 결정 2026-11-14로 #691의 "확정됨: … [바꾸기]"를 바꿈).
   * "공정: 아연도금", "산업: 기계·설비". 그 아래에 지금 값이 고른 채로 보이고 바로 고친다.
   */
  currentLine: (kind: 'PROCESS' | 'INDUSTRY' | 'MATERIAL', names: string) =>
    `${kind === 'PROCESS' ? '공정' : kind === 'MATERIAL' ? '소재' : '산업'}: ${names}`,
  /** #958 부품 소재(하나만). 확정 공정 모두에 같은 소재로 저장된다. 공정이 없으면 답만 남는다. */
  materialPreview: (name: string) =>
    `저장하면 이 회사의 부품 소재가 '${name}'(으)로 확정 공정 모두에 저장됩니다. 공정이 정해지기 전이면 답만 남습니다.`,
  /** 지금 값과 다르게 골랐을 때 그 자리에 보인다(저장 전). "변경됨: 방위산업 → 방위산업, 자동차 부품" */
  changedLine: (before: string, after: string) => `변경됨: ${before} → ${after}`,
  inPlaceHint: '다르면 여기서 바로 고칩니다. 그대로 두고 저장하면 바뀌지 않습니다.',
  /** 지금 값을 모두 뺐을 때. 하나도 안 고른 채로는 바뀌지 않는다. */
  clearedHint: '한 항목 이상 선택해야 변경됩니다. 선택하지 않으면 현재 값이 유지됩니다.',
} as const;

/** #847(PM 결정 2026-11-17): "방문"을 "대면"으로(외근·내방은 종류 칸에서 고른다). */
export const contactMethodLabels = { CALL: '전화', EMAIL: '메일', VISIT: '대면' } as const;
export const contactResultLabels = { REACHED: '연결됨', ABSENT: '부재', DECLINED: '거절' } as const;
/** 접촉 때 AI 판단이 맞았나(#531). 외주처가 있어 거절해도 사실이 맞으면 "맞음"이다. */
export const judgmentCheckLabels = {
  MATCHED: '맞음',
  MISMATCHED: '다름',
  UNKNOWN: '미확인',
} as const;
/** 거절 이유 코드(LostReasonCode) 쉬운 말. 영업 단계가 거절일 때 고른다. */
export const lostReasonLabels = {
  PRICE: '가격',
  LEAD_TIME: '납기',
  INCUMBENT_SUPPLIER: '기존 거래처 유지',
  NO_DEMAND: '수요 없음',
  QUALITY_CERT: '품질·인증 요건',
  OTHER: '기타',
} as const;
export const noteKindLabels = { MEMO: '메모', RESEARCH: '자료 조사' } as const;
export const reviewItemKindLabels = {
  QUESTION: 'AI 확인 질문',
  DATA_NOT_FOUND: '관련 자료를 찾지 못했습니다.',
  DATA_INSUFFICIENT: '자료 부족',
  OWN_PLATING_LINE_SUSPECTED: '표면처리를 직접 하는 회사일 수 있음',
  ITEM_INPUT_PROPOSAL: 'AI 제안 점수 입력',
  PROCESS_LINK_PROPOSAL: 'AI 제안 공정 연결',
} as const;
/** 꼬리표 글자. 질문은 뒤에 "·상대 회사" / "·거산"이 붙는다. */
export const reviewItemKindTagLabels = {
  QUESTION: 'AI 질문',
  DATA_NOT_FOUND: '관련 자료를 찾지 못했습니다.',
  DATA_INSUFFICIENT: '자료 부족',
  OWN_PLATING_LINE_SUSPECTED: '표면처리 직접 · 확인 필요',
  ITEM_INPUT_PROPOSAL: 'AI 제안 점수 입력',
  PROCESS_LINK_PROPOSAL: 'AI 제안 공정 연결',
} as const;

/**
 * "표면처리를 직접 하는 회사일 수 있음" 표시(#319, 결정 2026-11-06). 카드 꼬리표 글자와 근거 줄 이름.
 * 거산이 표면처리를 하는 회사라서 같은 일을 하는 회사는 영업 대상이 아닐 수 있다. 자동으로 빼지 않고 담당자가 확인한다.
 */
export const ownPlatingLine = {
  tag: '표면처리를 직접 하는 회사일 수 있음 · 확인 필요',
  /** 근거 줄 이름. 카드에 이미 있는 "추천 근거"와 헷갈리지 않게 "확인 근거"로 한다. 예: 확인 근거 | 생산품 "알루미늄 아노다이징" */
  basisLabel: '확인 근거',
} as const;
/**
 * 공급망 위치(#860, PM 결정 2026-11-19). 거산은 도금 후처리 업체라 2·3차 가공업체가 영업 대상이고,
 * 1차 완성품·조립 업체는 보통 가공·도금을 협력사에 맡긴다(거산 실무자 의견). 1차도 목록에서 빼지 않는다.
 */
export const supplyTierLabels = {
  /** 카드 꼬리표. 예: "2·3차 가공 · AI 추정" */
  tag: { TIER2_3: '2·3차 가공 · AI 추정', TIER1: '1차 완성품·조립 · AI 추정' },
  /** "한눈에" 줄 이름과 값. 예: 공급망 위치  1차 완성품·조립 — 철도차량 완성품 조립 납품 (생산품 기준 AI 추정 · 확인 전) */
  label: '공급망 위치',
  value: { TIER2_3: '2·3차 가공업체', TIER1: '1차 완성품·조립 업체' },
  hint: { TIER2_3: '', TIER1: '협력 가공사를 물어볼 곳' },
  source: { PRODUCT: '생산품 기준 AI 추정 · 확인 전', HOMEPAGE: '홈페이지 기준 AI 추정 · 확인 전' },
  /** 통화에서 들은 답("도금 업체는 누가 정하나요?")이 있으면 먼저. 예: 도금 업체: 발주처가 지정 · 통화 11/19 */
  called: (answer: string, date: string) => `도금 업체: ${answer} · 통화 ${date}`,
  /**
   * #890(PM 결정 2026-11-22) 1차인지 2·3차인지 분명하지 않은 회사(AI 판단 "모름"). 카드 검토사항 줄에 "1차/2·3차",
   * 상세 "한눈에"에 이 줄. 예: 확인 필요 · 회사명은 변압기 완제품, 생산품은 변압기 부품 — 통화에서 "도금 업체는 누가 정하나요?"로 확인
   */
  unclear: '확인 필요',
  unclearAsk: '통화에서 "도금 업체는 누가 정하나요?"로 확인',
  unclearDefault: '1차인지 2·3차인지 생산품만으로는 알 수 없음',
} as const;
/** 공급망 위치 답을 받는 꼬리 질문 id(examples/sales-questions.yaml, id는 바꾸지 않는다). */
export const PLATER_DECIDER_QUESTION_ID = 'PLATER_DECIDER';
export const reviewItemSourceLabels = {
  AI: 'AI 조사',
  CASE_FILE: '사례 파일',
  RULE: '평가 규칙',
} as const;

/** 카드 영업 단계 꼬리표 색. 미접촉은 꼬리표를 보이지 않는다. */
export const outcomeStatusTone: Record<string, StatusTone> = {
  IN_PROGRESS: 'wait',
  SAMPLE_OR_REGISTRATION_APPROVED: 'ok',
  ON_HOLD: 'neutral',
  WON: 'ok',
  LOST: 'no',
};

/** 상세 하단 "기록" 영역(U5): 접촉 시도 / 영업 메모 / 영업 단계 / 다음 일정. */
export const recordsArea = {
  /** #773: 넓은 화면에서 기록 남기기가 오른쪽 칸에 있을 때 이 자리의 안내. */
  inDock: '기록 남기기·전달 사항은 오른쪽 영업 코치 칸에 있습니다.',
  title: '기록',
  /** 접촉 시도와 영업 메모를 한 칸으로 합친 입력(2026-11-04 PM): 종류를 고르면 아래 입력이 바뀐다. */
  entryTitle: '기록 남기기',
  /** #847: 메모 받는 사람 칸의 첫 보기(고르지 않으면 그냥 메모). */
  noteToNone: '받는 사람 없음 (메모만)',
  entryKind: '종류',
  contactMethod: '방법',
  contactResult: '결과',
  judgmentCheck: 'AI 판단 확인',
  contactDate: '날짜',
  contactSave: '접촉 기록 저장',
  /**
   * 제외한 회사에 접촉을 남기려 할 때 그 자리에서 한 번 묻는다(#697, PM 결정 2026-11-13). 창은 띄우지 않는다.
   * 제외가 아닌 회사는 묻지 않고, 접촉을 남기면 서버가 검토 의견을 "영업 대상"으로 정한다.
   */
  excludedAsk: '제외한 회사입니다. 영업 대상으로 되돌릴까요?',
  excludedRestoreSave: '영업 대상으로 되돌리고 저장',
  excludedKeepSave: '제외인 채로 저장',
  /** 상세 머리 "접촉 3회 (전화 2 · 방문 1)". 0회인 방법은 빼고, 접촉이 없으면 "접촉 없음". */
  contactCount: (total: number, call: number, email: number, visit: number) => {
    const parts = [
      call > 0 ? `전화 ${call}` : '',
      visit > 0 ? `방문 ${visit}` : '',
      email > 0 ? `메일 ${email}` : '',
    ].filter(Boolean);
    return total === 0 ? '접촉 없음' : `접촉 ${total}회 (${parts.join(' · ')})`;
  },
  noteLabel: '메모 내용',
  noteCounter: (used: number, max: number) => `${used} / ${max}자`,
  noteHint:
    '메모는 추가 등록만 가능하며 수정하거나 삭제할 수 없습니다. 이 메모는 외부로 나가지 않습니다.',
  noteSave: '메모 남기기',
  researchSave: '자료 조사 남기기',
  stageTitle: '영업 단계',
  stageCurrent: '현재 단계',
  stageNone: '아직 기록 없음',
  stageReasonLabel: '거절 사유',
  stageReasonRequired: '거절 사유를 적어 주세요',
  /** 거절 이유 선택 상자(2026-11-04). 코드를 고르고, 기타일 때만 자유 글이 필수다. */
  stageLostCodeLabel: '거절 이유',
  stageLostCodeRequired: '거절 사유를 선택해 주세요.',
  stageOtherReasonRequired: '기타를 선택한 경우 사유를 입력해 주세요.',
  stageReasonOptionalLabel: '거절 사유 (선택)',
  /** "거절 · 가격" */
  stageCurrentLost: (label: string) => `거절 · ${label}`,
  stageSave: '단계 저장',
  scheduleTitle: '다음 일정',
  scheduleDate: '날짜',
  scheduleNote: '할 일 한 줄',
  scheduleSave: '일정 저장',
  savedPrefix: '저장됨',
  saveFailed: '저장하지 못했습니다. 다시 시도',
  pickStaffFirst: '먼저 담당자를 선택해 주세요.',
  required: '필수',
  selectPlaceholder: '선택해 주세요',
  /** 세 칸을 "한 일 → 지금 단계 → 다음 할 일" 순서로 읽게 하는 안내(#433, PM 결정 2026-11-08). */
  /** 2026-11-13 PM 지시(#674): 단계는 꼬리 질문 답으로 저절로 저장되므로 안내에서 "지금 단계"를 뺐다(전에는 세 칸). */
  /** 2026-11-13 PM 결정(#683): 다음 일정도 꼬리 질문에서 같이 잡으므로 ①·② 두 걸음 안내를 한 줄로 줄였다. */
  flowGuide: '접촉·추가 확인 질문·메모·다음 일정을 등록해 주세요. 영업 단계는 자동으로 반영됩니다.',
  /** "다음 일정" 칸은 기본으로 접어 두고 이 한 줄만 보인다(#683). 누르면 그 자리에서 펼쳐진다. */
  scheduleCurrent: (date: string, note: string) =>
    note ? `지금 일정: ${date} ${note}` : `지금 일정: ${date}`,
  scheduleNone: '다음 일정 없음',
  scheduleFixOpen: '일정만 바꾸기',
  scheduleNewOpen: '일정 등록',
  scheduleFixClose: '접기',
  /** 통화 없이 일정만 잡기(#691): 종류를 고르면 "할 일 한 줄"이 그 말로 채워진다(고쳐 쓸 수 있다). */
  scheduleKind: '종류',
  scheduleOnlyHint: '일정만 등록할 수 있습니다. 일정 유형을 선택하면 기본 내용이 입력됩니다.',
  /** 상세 머리의 바로 가기 단추(#691). 누르면 적는 곳의 "기록 남기기" 칸으로 내려간다. */
  goRecord: '기록 남기기',
  /** "영업 단계" 칸은 기본으로 접어 두고 이 한 줄만 보인다(#674). 누르면 그 자리에서 펼쳐진다. */
  stageFixAsk: '단계가 잘못됐나요?',
  stageFixOpen: '단계 수정',
  stageFixClose: '접기',
  stepOne: '①',
  stepTwo: '②',
  stepThree: '③',
  /**
   * 접촉을 저장하면 서버가 꼬리 질문 답에 따라 단계를 정한다(#607 앞으로만, #643 보류·성사·거절까지).
   * 아래 선택 칸은 잘못됐을 때 고치는 용도다.
   */
  stageAutoHint:
    '단계는 추가 확인 질문의 답변에 따라 자동으로 저장됩니다. 단계가 잘못된 경우 여기에서 수정해 주세요.',
} as const;

/**
 * [관심] 단추(#357, 약속 v3 #356): 목록 카드와 상세 머리. 관심은 영업 단계가 아니라 켜고 끄는 표시다.
 * 끄기가 거부될 때의 문구는 서버가 주는 글을 그대로 보이므로 여기에 두지 않는다.
 */
export const bookmarkTexts = {
  /** 꺼져 있을 때 단추 글자. 누르면 관심 기업으로 담긴다. */
  off: '관심',
  /** 켜져 있을 때 단추 글자. */
  on: '관심 기업',
  pickStaffFirst: '관심 기업으로 등록하려면 담당자를 선택해 주세요.',
} as const;

/** 상세 "검토사항" 영역(U5): 담당자가 확인하면 체크. 목록은 평가 결과에서 나오고 체크 상태만 저장된다. */
export const reviewArea = {
  title: '검토사항',
  /** "확인 2 / 5" */
  progress: (done: number, total: number) => `확인 ${done} / ${total}`,
  hint: '담당자가 확인한 항목에 체크하세요. 체크와 체크 해제는 모두 기록으로 남고 지워지지 않습니다.',
  empty: '검토할 항목이 없습니다.',
  listLabel: '검토사항 목록',
  /** 꼬리표: [AI 질문·상대 회사] [AI 질문·거산] [자료 못 찾음] [자료 부족] */
  tag: (kind: string, targetLabel?: string | null) => {
    const base =
      kind in reviewItemKindTagLabels ? reviewItemKindTagLabels[kind as ReviewItemKind] : kind;
    return kind === 'QUESTION' && targetLabel ? `${base}·${targetLabel}` : base;
  },
  checkedBy: (name: string, date: string) => `${name} · ${date} 확인`,
  checkLabel: (text: string) => `확인함: ${text}`,
  saveFailed: '저장하지 못했습니다. 다시 시도',
  pickStaffFirst: '먼저 담당자를 선택해 주세요.',
  /** 질문 줄의 [답 적기] / [답 고치기] (2026-11-04). 답은 영업 메모처럼 내부 전용이다. */
  replyAdd: '답 적기',
  replyEdit: '답변 수정',
  replyButtonLabel: (text: string) => `답 적기: ${text}`,
  replyInputLabel: '질문에 대한 답',
  replyPlaceholder: '들은 답을 한두 문장으로 적으세요',
  replyHint:
    '답은 내부에서만 보이고 밖으로 나가지 않습니다. 저장하면 이전 답은 활동 이력에 남습니다.',
  replyMaxLength: 500,
  replyCounter: (count: number, max: number) => `${count} / ${max}자`,
  replySave: '답 저장',
  replyCancel: '취소',
  replyRequired: '답을 적어 주세요',
  /** "답: 2024년에 KS 인증 받았다고 함" */
  replyPrefix: '답:',
  /** "박 이사 · 11/6" */
  repliedBy: (name: string, date: string) => `${name} · ${date}`,
  replySaveFailed: '답을 저장하지 못했습니다. 다시 시도',
  /**
   * AI 제안 줄의 [확정]·[고치기](#498, PM 결정 2026-11-09). 제안 줄에는 체크 상자 대신 이 단추가 붙는다.
   * [고치기]는 줄 안에 드롭다운이 열려(모달 없음) 단계 하나를 고른다. 공정 연결 제안은 1차에 [확정]만.
   */
  proposalConfirm: '확정',
  proposalFix: '수정',
  proposalConfirmLabel: (text: string) => `확정: ${text}`,
  proposalFixLabel: (text: string) => `${text} 수정`,
  stepPickerLabel: '고칠 단계',
  stepPlaceholder: '단계를 선택해 주세요.',
  stepSave: '이 단계로 확정',
  stepCancel: '취소',
  /**
   * 자료 줄("자료 못 찾음"·"자료 부족")의 [붙여넣고 조사](#260, PM 결정 2026-11-04). 공개 본문만 붙여 넣고,
   * 서버는 기존 홈페이지 조사 요청(url + pastedText)으로 근거를 뽑아 다시 평가한다. 줄 안 인라인(모달 없음).
   */
  /**
   * 자료 줄의 [메모 적기]/[메모 고치기](#260, PM 결정 2026-11-04). 기록용이라 점수는 안 바뀌고 밖으로 나가지 않는다.
   * 줄 안 인라인 입력(모달 없음, 500자). 저장하면 줄 아래 "메모: … — 박 이사 · 11/20".
   */
  memoAdd: '메모 적기',
  memoEdit: '메모 수정',
  memoButtonLabel: (text: string) => `메모 적기: ${text}`,
  memoInputLabel: '자료 조사 메모',
  memoPlaceholder: '찾은 내용과 출처 주소를 적으세요. 예: 홈페이지 연혁에 2023 납품 기재 https://…',
  memoHint:
    '기록용 메모입니다. 점수는 바뀌지 않고 밖으로 나가지 않습니다. 저장하면 이전 메모는 활동 이력에 남습니다.',
  memoMaxLength: 500,
  memoCounter: (count: number, max: number) => `${count} / ${max}자`,
  memoSave: '메모 저장',
  memoCancel: '취소',
  /** "메모: 홈페이지 연혁에 2023 납품 기재" */
  memoPrefix: '메모:',
  memoSaveFailed: '메모를 저장하지 못했습니다. 다시 시도',
  pasteButton: '공개 본문 조사',
  pasteButtonLabel: (text: string) => `공개 본문 조사: ${text}`,
  pasteUrlLabel: '출처 주소 (공개 홈페이지·공고)',
  pasteUrlPlaceholder: 'https://',
  pasteTextLabel: '공개 본문',
  pasteTextPlaceholder: '공개된 홈페이지 글이나 공고 본문을 붙여 넣어 주세요',
  pasteHint: '공개 자료만 됩니다. 붙여넣은 글은 AI에 보내 근거를 뽑고 다시 평가합니다.',
  pasteInvalidUrl: '출처 주소는 http:// 또는 https:// 로 시작해야 합니다.',
  pasteEmpty: '붙여 넣은 내용이 비어 있습니다.',
  pasteSubmit: '조사',
  pasteCancel: '취소',
  pasteRunning: '조사 중입니다. 최대 1분 걸릴 수 있습니다.',
  pasteLocked: '이 조사는 지금 다시 누를 수 없습니다.',
  pasteReload: '새로 불러오기',
  /**
   * 줄이 많을 때의 묶음(#619, PM 요청 2026-11-13). "확인 필요"만 펼쳐 두고 나머지 두 묶음은 접어 둔다.
   * 줄 글은 서버가 준 그대로이고 여기에는 묶음 머리 문구만 둔다.
   */
  /** "확인 필요 0 / 3" — 펼쳐 둔 묶음의 줄만 센다. */
  askProgress: (done: number, total: number) => `확인 필요 ${done} / ${total}`,
  askEmpty: '현재 확인할 항목이 없습니다. 아래 항목을 선택하면 상세 내용을 볼 수 있습니다.',
  /** "아직 근거·자료가 없는 항목 10개 보기" / "AI 공정 연결 제안 7개 보기 · 아연도금, 아노다이징 외 5개" */
  foldHead: (
    group: 'gap' | 'process',
    count: number,
    open: boolean,
    shown: readonly string[],
    rest: number,
    recorded: number,
  ) => {
    const title = group === 'gap' ? '아직 근거·자료가 없는 항목' : 'AI 공정 연결 제안';
    const nameText =
      shown.length > 0 ? ` · ${shown.join(', ')}${rest > 0 ? ` 외 ${rest}개` : ''}` : '';
    const recordedText = recorded > 0 ? ` · 기록한 줄 ${recorded}개` : '';
    return `${open ? '▾' : '▸'} ${title} ${count}개 ${open ? '접기' : '보기'}${nameText}${recordedText}`;
  },
  foldListLabel: (group: 'gap' | 'process') =>
    group === 'gap' ? '근거·자료가 없는 항목 목록' : 'AI 공정 연결 제안 목록',
  /** 검토사항 맨 위 "왜 추천했나" 한 줄. 고른 이유·등록 사실은 바로 위 "이 회사 한눈에"에 있어 다시 적지 않는다. */
  whyTitle: '추천 근거',
  whyProcesses: (names: readonly string[]) => `연결된 공정: ${names.join(', ')}`,
  /** 확정된 공정이 없고 AI 제안만 있을 때(#659). "…AI 제안 5개(아연도금, 아노다이징 외 3개) — 통화 뒤 꼬리 질문에서 확정하세요" */
  whyProcessUnconfirmed: (count: number, shown: readonly string[], rest: number) => {
    const names = shown.length > 0 ? `(${shown.join(', ')}${rest > 0 ? ` 외 ${rest}개` : ''})` : '';
    return `맞는 공정이 아직 확인 전입니다 · AI 제안 ${count}개${names} — 통화 뒤 추가 확인 질문에서 확정하세요`;
  },
  whySeeGlance: '선정 근거와 등록 정보는 위 "기업 개요"에서 확인할 수 있습니다.',
  /**
   * 확정된 공정 한 줄(#659, PM 지시 2026-11-13): "공정 적합성 검토" 구역을 빼고 여기 한 줄로 합쳤다.
   * 첫 공정만 소재·판정까지 적고 나머지는 "외 n개". 예: "공정: 아연도금(전기아연도금) · 소재 철 · 통과 외 1개"
   */
  whyProcessLine: (name: string, material: string | null, result: string | null, rest: number) =>
    `공정: ${[name, material ? `소재 ${material}` : null, result].filter((part) => part !== null).join(' · ')}${rest > 0 ? ` 외 ${rest}개` : ''}`,
  /** 마우스를 올리면 보이는 공정 한 개의 자세한 말. 예: "아연도금 · 소재 철 · 통과 — 지금 단계 필수 요구 통과" */
  whyProcessDetail: (
    name: string,
    material: string | null,
    result: string | null,
    reason: string | null,
  ) =>
    `${[name, material ? `소재 ${material}` : null, result].filter((part) => part !== null).join(' · ')}${reason ? ` — ${reason}` : ''}`,
  /** 확정된 공정이 없고 AI 제안만 있을 때. 예: "공정 확인 전 · AI 제안 5개(아연도금, 아노다이징, 흑착색 외 2개)" */
  whyProcessPending: (count: number, shown: readonly string[], rest: number) => {
    const names = shown.length > 0 ? `(${shown.join(', ')}${rest > 0 ? ` 외 ${rest}개` : ''})` : '';
    return `공정 확인 전 · AI 제안 ${count}개${names}`;
  },
} as const;

/** 상세 "기록" 아래 타임라인(U5): GET /activity를 최근 순으로. */
export const timelineArea = {
  /** #803: 최근 5묶음 아래 [더 보기 8건]. */
  showMore: (n: number) => `더 보기 ${n}건`,
  showLess: '접기',
  title: '활동 이력',
  empty: '아직 기록이 없습니다.',
  loadFailed: '활동 이력을 불러오지 못했습니다.',
  retry: '다시 불러오기',
  loading: '불러오는 중',
  system: '시스템',
  listLabel: '활동 이력 목록',
  /** 묶음 전환 단추(#389). 기본은 전체. */
  groupFilterLabel: '활동 이력 필터',
  groupAll: '전체',
  groupEmpty: (group: string) => `${group} 기록이 아직 없습니다.`,
  /** 기록 취소(#254): 내 기록 줄의 [잘못 입력]과 줄 안에 열리는 확인 한 줄(모달 없음). */
  cancelButton: '기록 취소',
  cancelButtonLabel: (summary: string) => `기록 취소  ${summary}`,
  cancelPrompt: '접촉 기록을 취소하면 집계에서 제외됩니다. 사유(선택)',
  cancelReasonLabel: '취소 이유(선택)',
  cancelReasonMaxLength: 200,
  cancelConfirm: '취소 확정',
  cancelClose: '닫기',
  cancelBusy: '표시하는 중',
  cancelFailed: '기록을 취소하지 못했습니다.',
  /** 취소된 줄 아래 한 줄. 예: "취소 · 박 이사 · 11/06". */
  cancelledNote: (name: string, date: string) =>
    `취소 · ${[name, date].filter(Boolean).join(' · ')}`,
} as const;

/**
 * #849 활동 이력 3층(흐름 줄 · 내용 카드 · AI 피드백). 저장은 그대로이고 화면에서만 나눈다.
 * 거르기 단추 6개와 흐름 줄·카드·접힌 AI 피드백·날짜 구분선···· 메뉴 글.
 */
export const timelineLayers = {
  filters: {
    FLOW: '흐름',
    CONTACT: '접촉',
    MEMO: '메모',
    AI: 'AI 피드백',
    FACT: '확인한 사실·의견',
  },
  /** 흐름 줄. 예: "접촉 → 견적·샘플 · 다음 일정 11/18 방문". */
  flowLine: (from: string | null, to: string, schedule: string | null) =>
    [from ? `${from} → ${to}` : to, schedule ? `다음 일정 ${schedule}` : null]
      .filter(Boolean)
      .join(' · '),
  flowLabel: '영업 흐름',
  /** 접촉 카드 제목. 예: "전화 연결됨". */
  contactTitle: (method: string, result: string | null) =>
    result ? `${method} ${result}` : method,
  /** 접촉한 날 아래로 옮긴 묶음의 머리 시각. 예: "11/17 22:54 저장". */
  savedAt: (when: string) => `${when} 저장`,
  /** 칩 예비 말(질문 파일을 못 받았을 때). 보통은 기록 칸과 같은 "수신"·"내방"(#847). */
  firstMoverChip: (who: string, visit: boolean) => (visit ? `${who} 옴` : `${who} 먼저`),
  aiTag: 'AI 피드백',
  callPrepTag: '다음 통화 준비',
  /** 접촉 카드 안 접힌 AI 피드백 단추. */
  aiToggle: (n: number, open: boolean) => (open ? `AI 피드백 접기` : `AI 피드백 ${n}건 보기`),
  /** 날짜 구분선. 예: "11월 17일 (화) · 오늘". */
  dateLine: (month: number, day: number, weekday: string, relative: string | null) =>
    `${month}월 ${day}일 (${weekday})${relative ? ` · ${relative}` : ''}`,
  today: '오늘',
  yesterday: '어제',
  weekdays: ['일', '월', '화', '수', '목', '금', '토'],
  /** ··· 메뉴(잘못 입력이 들어 있다). */
  menuButton: '···',
  menuLabel: (summary: string) => `기록 메뉴 열기: ${summary}`,
} as const;

/**
 * 상세 "비슷한 회사 참고"(#269, PM 결정 2026-11-04 A안)와 영업 전략 영역의 "참고한 이력" 상자.
 * 같은 공정·산업군 다른 회사 최대 5곳의 영업 단계·거절 이유·마지막 접촉·최근 메모를 내부에서만 본다.
 */
export const peersArea = {
  title: '비슷한 회사 참고',
  /** 영역 머리 한 줄. 메모가 들어 있어 영업 메모와 같은 취급이다. */
  internalNote: '내부 참고 · 외부 전송 안 함',
  loading: '불러오는 중',
  loadFailed: '비슷한 회사를 불러오지 못했습니다.',
  retry: '다시 불러오기',
  empty: '같은 공정·산업군의 다른 회사가 아직 없습니다.',
  listLabel: '비슷한 회사 목록',
  /** #803: 요약 한 줄 아래 접힌 회사 줄 "회사 5곳 보기". */
  foldList: (n: number) => `회사 ${n}곳 보기`,
  /** 요약 줄 묶음 사이 구분 "같은 공정 4곳 · 산업군 2곳 | 접촉 1 · 거절 1(가격) | 전화 연결 3/5". */
  summaryDivider: ' | ',
  summaryCounts: (processCount: number, industryCount: number) =>
    `같은 공정 ${processCount}곳 · 산업군 ${industryCount}곳`,
  /** "거절 3(가격 2 · 납기 1)" 처럼 거절 건수 뒤에 이유 상위를 붙인다. */
  stageCount: (label: string, count: number, reasons?: string) =>
    reasons ? `${label} ${count}(${reasons})` : `${label} ${count}`,
  reasonCount: (label: string, count: number) => `${label} ${count}`,
  reachCount: (method: string, reached: number, tried: number) =>
    `${method} 연결 ${reached}/${tried}`,
  sameProcess: '같은 공정',
  sameIndustry: '같은 산업군',
  noStage: '영업 기록 없음',
  /** 거절이면 "거절 · 가격". */
  lostWithReason: (stage: string, reason: string) => `${stage} · ${reason}`,
  noContact: '접촉 기록 없음',
  /** "11/06 전화" */
  lastContact: (date: string, method: string) => [date, method].filter(Boolean).join(' '),
  notePrefix: '메모:',
  /** 메모 줄은 120자에서 자르고 "…". */
  noteMaxLength: 120,
  openCompanyLabel: (name: string) => `${name} 상세 보기`,
  /** 영업 전략 영역(#27)의 "참고한 이력" 상자. 초안 글(공개 자료 기반 AI)과 섞지 않는다. */
  referenceTitle: '참고한 이력',
  referenceCompaniesShown: 2,
} as const;

/** 활동 이력 묶음(#389) 쉬운 말. 묶음 정의는 components/records/activityGroups.ts. */
export const activityGroupLabels = {
  SALES: '영업 활동',
  FACT: '사실',
  FEEDBACK: '의견',
} as const;

/** 활동 이력 종류(ActivityKind) 쉬운 말. */
export const activityKindLabels: Record<ActivityKind, string> = {
  CLASSIFICATION: '분류',
  OPINION: '의견',
  BOOKMARK: '관심',
  APPROVAL: '승인',
  CONTACT_ATTEMPT: '접촉 시도',
  REPLY: '답 기록',
  OUTCOME: '영업 단계',
  EVIDENCE_GRADE_CONFIRMED: '근거 등급 확인',
  RELATION_CONFIRMED: '거래 관계',
  NOTE: '메모',
  RECORD_CANCELLED: '기록 취소',
  CHANGE: '변경 기록',
  ADVICE: '남긴 피드백',
};

/** 상세 머리 지도 링크 글자. */
export const mapLinkLabels = {
  naver: '네이버 지도에서 보기',
  kakao: '카카오맵에서 보기',
} as const;

/** 상세 "추천 이유"의 요약 줄 앞에 쓰는 짧은 항목 이름(PM 결정 2026-10-27, #145). 표에 없는 코드는 긴 이름을 그대로 쓴다. */
export const itemShortLabels: Record<string, string> = {
  NEW_PRODUCT: '제품',
  NEW_MATERIAL: '소재',
  NEW_RECORD: '납품실적',
  NEW_PERF: '처리 목적',
  SIG_EXPAND: '증설',
  SIG_ORDER: '수주',
  SIG_BID: '구매·외주 의향',
  SIG_HIRE: '관심',
};

/** 점수 자세히 보기 — 전문 용어(E/P/S/R)는 여기서만 쓴다(BR10.9). */
export const scoreDetails = {
  E: '현재 평가점수 E',
  P: '조사 항목 배점 합계 P',
  S: '확인 비율 S (E÷P×100)',
  R: '조사 시 상한 R',
  C: '평가 항목 조사율 C',
  expand: '펼치기',
  collapse: '접기',
  itemColumns: {
    label: '항목',
    weight: '배점',
    matchRate: '평가 기준 적합도',
    certainty: '근거 확인 수준',
    decay: '최신성 반영계수',
    score: '점수',
    state: '상태',
  },
  unavailable: '자료 미확보',
  ruleVersionPrefix: '규칙 설정',
  datasetPrefix: '거산 역량 자료 구분',
  evaluatedPrefix: '평가',
} as const;

/**
 * 상세 점수표의 표시 묶음(#611, PM 결정 2026-11-14). 계산은 그대로 두고 8항목을 묶어 보이기만 한다.
 * 어느 항목이 어느 묶음인지는 components/detail/scoreGroups.ts 한 곳에 있다.
 */
export const scoreGroups = {
  titles: {
    PROCESS: '① 공정 적합성',
    OUTSOURCE: '② 외주 가능성',
    DISTANCE: '③ 가까운가',
    FIT: '④ 역량 적합성',
    TIMING: '⑤ 구매 시점 신호',
    OTHER: '그 밖',
  },
  /** 묶음 제목 줄: "① 공정이 맞나 · 30/35" (이 묶음 항목 점수의 합 / 배점의 합) */
  head: (title: string, score: number, weight: number) => `${title} · ${score}/${weight}`,
  /** 거리는 점수 항목이 아니다(#222). */
  distanceNote: '거리는 평가 점수에 반영하지 않습니다. 확인된 거리는 기업 개요에 표시됩니다.',
  /** 서버가 이 묶음의 항목을 하나도 보내지 않았을 때. */
  emptyNote: '이 묶음에 해당하는 점수 항목이 없습니다.',
} as const;

/** 점수 항목 상태. 표 밖 상태는 labelFor가 코드 그대로 보이고 콘솔에 경고한다. */
export const scoreStateLabels: Record<string, string> = {
  CONFIRMED: '확인',
  NO_SIGNAL: '신호 없음',
  STRONG: '강한 추정',
  WEAK: '약한 추정',
  MISMATCH: '불일치',
  NO_BONUS: '가점 없음',
  UNAVAILABLE: '자료 미확보',
};

/**
 * 추천 목록 [엑셀 내려받기](#217). 지금 걸러 본 목록 전체를 내부용 엑셀로 받는다.
 * 파일에는 회사·공정·점수·단계·다음 일정 다섯 열만 있고 영업 메모·대표번호는 담지 않는다(약속 C4).
 */
export const listExport = {
  button: '엑셀 내려받기',
  /** 단추에 마우스를 올리면 보이는 풀이. */
  hint: '현재 필터가 적용된 전체 목록을 내부용 엑셀로 내려받습니다. 영업 메모와 대표번호는 제외됩니다.',
  done: (fileName: string) =>
    `${fileName} 파일을 내려받았습니다. 내부용이며 고객 제출용이 아닙니다.`,
  failed: '엑셀을 내려받지 못했습니다.',
  /** 서버가 파일 이름을 주지 않았을 때 쓰는 이름. */
  defaultFileName: '거산_추천목록.xlsx',
  /** 서버 없이 가짜 응답으로 화면만 볼 때. */
  noFixture: '서버 없이 화면만 보는 중에는 엑셀을 만들 수 없습니다.',
} as const;

/** 영업 분석(#608): 영업 기록만으로 계산한 공정별·회사별 표. 내부 참고용이고 밖으로 나가지 않는다. */
export const salesAnalysisTexts = {
  loadError: '영업 분석표를 불러오지 못했습니다.',
  /** 맨 위 꼬리표(#845). "밖으로 안 나감"은 [분석 받기](#824, PM 결정 #821) 뒤로 맞지 않아 이 화면에서는 쓰지 않는다. */
  badge: '내부 검토용',
  intro:
    '영업 지표는 저장된 접촉·단계·거절 사유 기록을 기준으로 집계합니다. [AI 분석 요청]을 선택할 때만 전화번호·이메일·이름을 제거하고 회사명을 가명 처리한 자료를 외부 AI에 전송합니다.',
  /** "11/13 09:00 기준 · 접촉 기록이 있는 회사 3곳 · 성사·거절은 최근 365일 안의 것만" */
  basis: (asOf: string | null, companyCount: number, windowDays: number) =>
    [
      asOf ? `${asOf} 기준` : null,
      `접촉 기록이 있는 회사 ${companyCount}곳`,
      `성사·거절 집계 기준 최근 ${windowDays}일`,
    ]
      .filter(Boolean)
      .join(' · '),
  olderExcluded: (count: number) =>
    `집계 기간 이전에 성사·거절된 기업 ${count}곳은 표에서 제외했습니다.`,
  countRule: (minSample: number) =>
    `표본이 ${minSample}건보다 적은 줄은 비율 없이 건수와 "표본 n건"만 보입니다. 한 회사가 공정·산업군이 여러 개면 각각 셉니다.`,
  /** #652부터: 확정된 공정·산업군만 센다. 확인 전 회사는 "확인 전" 한 줄에 모인다. */
  countRuleConfirmed: (minSample: number) =>
    `표본이 ${minSample}건보다 적은 줄은 비율 없이 건수와 "표본 n건"만 보입니다. 담당자가 확인한 공정·산업군으로만 세고, 아직 확인 전인 회사는 "공정 확인 전"·"산업 확인 전" 줄에 모읍니다.`,
  /** 공정별 표 아래(#684). 여러 공정·산업군이 확정된 회사는 줄마다 세므로 합계 줄을 따로 둔다. */
  sumNote:
    '확정된 공정·산업군이 여러 개인 회사는 줄마다 셉니다. 그래서 줄을 더하면 전체보다 클 수 있습니다. 전체 줄은 회사를 한 번씩만 셉니다.',
  /** 공정별 표 맨 위 합계 줄 이름(#684). */
  totalRow: '전체',
  overlapProcess: '공정',
  overlapIndustry: '산업',
  /** "이 중 다른 공정에도 든 회사 2곳" */
  overlap: (kind: string, count: number) => `이 중 다른 ${kind}에도 든 회사 ${count}곳`,
  /** AI 제안 적중 한 줄(#678). 지금은 공정만 센다. */
  hitProcess: '공정',
  /** "공정 12/15" — 적중/확정한 회사 */
  hitCount: (kind: string, hit: number, confirmed: number) => `${kind} ${hit}/${confirmed}`,
  hitWithRatio: (count: string, percent: number) => `${count} (${percent}%)`,
  hitLine: (parts: string) =>
    `AI 공정 제안 일치율 · ${parts} (제안 기업 중 담당자가 공정을 확정한 기업 기준)`,
  /** 단계별 접촉 표(#684). */
  stepTitle: '단계별 접촉',
  stepTableLabel: '단계별 접촉 분석표',
  stepNote:
    '접촉은 그 접촉을 저장하기 바로 전의 세부 단계에 셉니다(첫 접촉은 "연결 전"). "이 단계까지 접촉"은 그 단계에 처음 이른 접촉까지의 횟수이고, 건너뛴 단계에는 세지 않습니다. 표본이 적으면 평균·비율 없이 건수만 보입니다.',
  stepColumns: {
    step: '세부 단계',
    toReach: '이 단계까지 접촉',
    contacts: '이 단계에서 접촉',
    reach: '이 단계에서 방법별 연결/시도',
    ratio: '비율',
  },
  /** "평균 3.5번 (6곳)" */
  stepToReachAvg: (avg: number, count: number) => `평균 ${avg}번 (${count}곳)`,
  /** 표본이 적을 때: "2곳 · 모두 7번" */
  stepToReachSum: (count: number, sum: number) => `${count}곳 · 모두 ${sum}번`,
  /** "3곳 · 접촉 8번" */
  stepContacts: (count: number, contacts: number) => `${count}곳 · 접촉 ${contacts}번`,
  /** 회사별 표에서 확정된 공정·산업군이 없을 때. */
  unconfirmed: '확인 전',
  empty:
    '아직 접촉 기록이 없습니다. 회사 상세의 영업 기록에 전화·메일·방문을 남기면 여기에 모입니다.',
  emptyAction: '거래처 후보로 이동',
  /** 대시보드에서 옮겨 온 공정별·산업군별 막대(#679, PM 결정 2026-11-13). */
  breakdownTitle: '관심 기업 분포',
  breakdownNote:
    '이 막대는 관심 기업을 기준으로 세고 AI가 제안한 공정·산업도 함께 셉니다. 아래 표는 접촉 기록이 있는 회사를 확정된 공정·산업만으로 세어 기준이 다릅니다.',
  breakdownLoadError: '관심 기업 분포를 불러오지 못했습니다.',
  processTitle: '공정별',
  processTableLabel: '공정별 영업 분석표',
  companyTitle: '회사별',
  companyTableLabel: '회사별 영업 분석표',
  processColumns: {
    name: '공정 · 산업군',
    contacted: '접촉한 곳',
    inProgress: '진행 중',
    onHold: '보류',
    won: '성사',
    lost: '거절',
    avgToWon: '성사까지 평균 접촉',
    reach: '방법별 연결/시도',
    lostReasons: '거절 이유',
    ratio: '비율',
  },
  companyColumns: {
    name: '회사',
    process: '공정',
    industry: '산업군',
    contacts: '접촉',
    stage: '지금 단계',
    firstContact: '첫 접촉',
    lastContact: '마지막 접촉',
    sinceFirst: '첫 접촉 뒤',
    outcome: '결과',
  },
  none: '—',
  places: (count: number) => `${count}곳`,
  times: (value: number) => `${value}번`,
  days: (count: number) => `${count}일`,
  /** 공정 줄 아래 산업군 줄 앞머리. */
  industryPrefix: '└ ',
  /** "전화 2/3" — 연결/시도. */
  reach: (method: string, reached: number, tried: number) => `${method} ${reached}/${tried}`,
  reasonCount: (label: string, count: number) => `${label} ${count}`,
  methodCount: (label: string, count: number) => `${label} ${count}`,
  /** 표본이 기준보다 적을 때 비율 칸에 보이는 말. */
  sampleOnly: (count: number) => `표본 ${count}건`,
  wonRatio: (percent: number) => `성사 ${percent}%`,
  reachRatio: (method: string, percent: number) => `${method} 연결 ${percent}%`,
  /** "접촉 · 수요 확인" / "거절 · 가격" */
  stageWithDetail: (stage: string, detail: string) => `${stage} · ${detail}`,
  /** "첫 접촉 뒤 21일 만에 성사 (11/10)" */
  outcomeAfter: (days: number, stage: string, date: string | null) =>
    `첫 접촉 뒤 ${days}일 만에 ${stage}${date ? ` (${date})` : ''}`,
  openCompanyLabel: (name: string) => `${name} 상세 보기`,
} as const;

/** #802·#820: 영업 분석 아래 "기록에서 배우기" — 기준 숫자 없이 펼쳐 보이고, 결론은 사람이 확인한 것만. */
/**
 * #802(PM 결정 2026-11-20) 영업 분석 "기록에서 배우기" 맨 위 자동 요약. 저장된 기록에서 센 숫자로
 * 프로그램이 만든 문장이다(AI 없음, 무료). 결론이 아니라 한눈에 보는 요약이다.
 */
/** #802(PM 지시 2026-11-22) 영업 분석 "월별 추세": 최근 12개월, 기간 선택과 상관없이 기록에서 센 회사 수. */
export const monthlyTrendTexts = {
  title: '월별 추세',
  note: '최근 12개월 · 기간 선택과 상관없이 · 회사 수(AI 없음)',
  legend: { contacted: '접촉', won: '성사', lost: '거절' },
  /** 예: "11월: 접촉 5 · 성사 1 · 거절 2" */
  row: (month: string, contacted: number, won: number, lost: number) =>
    `${month}: 접촉 ${contacted} · 성사 ${won} · 거절 ${lost}`,
  monthLabel: (yearMonth: string) => `${Number(yearMonth.slice(5))}월`,
  empty: '최근 12개월에 접촉 기록이 없습니다.',
  /** #972 선 그림 범례: 선은 접촉만 그리고 성사·거절은 달에 손을 올리면 뜨는 글과 아래 요약 문장으로 전한다. */
  lineLegend: '선 = 접촉한 회사 수 · 달에 손을 올리면 그달의 성사·거절도 보입니다',
} as const;

export const autoSummaryTexts = {
  title: '자동 요약',
  badge: 'AI 없음 · 무료 · 영업 기록 기반 집계',
  totals: (contacted: number, won: number, lost: number, onHold: number, inProgress: number) =>
    `접촉 ${contacted}곳 · 성사 ${won} · 거절 ${lost} · 보류 ${onHold} · 진행 중 ${inProgress}`,
  /** 예: "앞 기간(11/01~11/10) 대비 접촉 ↑3 · 성사 — · 거절 ↓1" */
  compared: (range: string, parts: string[]) => `앞 기간(${range}) 대비 ${parts.join(' · ')}`,
  compareNames: { contacted: '접촉', won: '성사', lost: '거절' } as Record<string, string>,
  failedAt: (step: string, count: number, total: number) =>
    `실패 ${total}곳 가운데 ${count}곳이 '${step}'에서 멈췄습니다.`,
  topReason: (reason: string, count: number) => `가장 많은 거절 이유: ${reason} (${count}건)`,
  success: (count: number, avg: number | null, firstVisit: number | null) =>
    `성사 ${count}곳` +
    (avg !== null ? `은 평균 ${avg}번 접촉했고` : '') +
    (firstVisit !== null
      ? ` 첫 방문은 평균 ${firstVisit}번째 접촉이었습니다.`
      : avg !== null
        ? '습니다.'
        : '.'),
  standout: (name: string, won: number, closed: number, overall: number) =>
    `${name}: 성사 ${won}/${closed} (전체 ${Math.round(overall * 100)}%) · 추가 검토 필요`,
  lowFill: (question: string, answered: number, eligible: number) =>
    `'${question}' 답이 ${eligible}번 물을 자리 중 ${answered}번만 채워졌습니다.`,
  early: (closed: number, need: number) =>
    `끝난 회사가 ${closed}곳이라 아직 결론은 이릅니다(표본 기준 ${need}곳).`,
  empty: '이 기간에는 요약할 기록이 없습니다.',
} as const;

export const salesPatternsTexts = {
  title: '영업 기록 패턴',
  intro:
    'AI 없이 저장된 영업 기록만 셉니다. 미리 정한 기준 없이 펼쳐 보이고, 끝난 회사가 표본 기준보다 적은 칸은 회색입니다.',
  loadError: '패턴을 불러오지 못했습니다. 위 그림과 표는 그대로 볼 수 있습니다.',
  /** "끝난 회사 12곳(성사 3곳) · 전체 성사율 25% · 표본 기준 10곳" */
  basis: (closed: number, won: number, overall: number | null, min: number) =>
    `끝난 회사 ${closed}곳(성사 ${won}곳)${
      overall === null ? '' : ` · 전체 성사율 ${Math.round(overall * 100)}%`
    } · 표본 기준 ${min}곳`,
  notEnough: '아직 기록이 적어 결론을 내지 않습니다. 숫자는 참고로만 보세요.',
  fillTitle: '기록 현황 · 추가 확인 질문 응답 기록률',
  fillNote: '지금부터 빈칸 없이 남기면 아래 표가 채워집니다.',
  /** "12번 물을 자리 중 9번 답함" */
  fillLine: (answered: number, eligible: number) => `${eligible}번 물을 자리 중 ${answered}번 답함`,
  standoutsTitle: '추가 검토 필요',
  standoutsBadge: '결론 아님 · 사람 확인 전',
  standoutsNote:
    '그 칸과 나머지가 둘 다 표본 기준을 넘는 칸 가운데 전체 성사율과 차이가 큰 칸입니다. 확인할 패턴으로 올리는 일은 기록이 쌓인 뒤에 합니다.',
  standoutsEmpty: '표본 기준을 넘는 칸이 아직 없습니다.',
  /** "성사율 75% (전체 40%보다 +35%p) · 성사 3 · 실패 1" */
  standoutLine: (ratio: number, overall: number, diff: number, won: number, failed: number) =>
    `성사율 ${Math.round(ratio * 100)}% (전체 ${Math.round(overall * 100)}%보다 ${
      diff > 0 ? '+' : ''
    }${Math.round(diff * 100)}%p) · 성사 ${won} · 실패 ${failed}`,
  failureTitle: '실패에서 배우기',
  /** "거절·보류 7곳 (보류 2곳)" */
  failureCount: (count: number, onHold: number) => `거절·보류 ${count}곳 (보류 ${onHold}곳)`,
  whereDropped: '어디까지 가서 멈췄나',
  noStep: '연결 전',
  why: '왜 — 거절 이유',
  stepAnswers: '멈춘 단계에서 들은 답',
  /** 펼친 표 한 줄: "성사 2 · 실패 3 · 진행 1 · 성사율 40%" 또는 "… · 표본 부족" */
  cells: (won: number, failed: number, inProgress: number, ratio: number | null) =>
    `성사 ${won} · 실패 ${failed}${inProgress ? ` · 진행 ${inProgress}` : ''}${
      ratio === null ? ' · 표본 부족' : ` · 성사율 ${Math.round(ratio * 100)}%`
    }`,
  contactsTitle: '방문 전 접촉 횟수별',
  contactsNote: '방문한 회사는 첫 방문 전까지, 방문이 없는 회사는 모든 접촉을 셉니다.',
  contactVisited: '방문함',
  contactNoVisit: '방문 없음',
  contactBuckets: {
    ZERO: '바로 방문',
    ONE: '1번',
    TWO: '2번',
    THREE: '3번',
    FOUR_PLUS: '4번 이상',
  } as Record<string, string>,
  gapTitle: '접촉 사이 가장 긴 간격별',
  gapNote: '구간은 보기용입니다(판단 기준이 아님).',
  gapBuckets: {
    WITHIN_WEEK: '1주 안',
    WITHIN_TWO_WEEKS: '2주 안',
    WITHIN_MONTH: '한 달 안',
    OVER_MONTH: '한 달 넘게',
    SINGLE_CONTACT: '접촉 한 번',
  } as Record<string, string>,
  answersTitle: '추가 확인 질문 답별',
  answersNote: '회사마다 그 질문의 마지막 답으로 셉니다.',
  successTitle: '성공 패턴',
  /** "성사 3곳 · 평균 4.3번 접촉" */
  successCount: (count: number, avg: number | null) =>
    `성사 ${count}곳${avg === null ? '' : ` · 평균 ${avg}번 접촉`}`,
  /** "처음 방문한 접촉 순번 — 성사 2번째 · 실패 방문 없음" */
  firstVisit: (won: number | null, failed: number | null) =>
    `처음 방문한 접촉 순번 — 성사 ${won ?? '방문 없음'}${won === null ? '' : '번째'} · 실패 ${
      failed ?? '방문 없음'
    }${failed === null ? '' : '번째'}`,
  combosTitle: '조합별 (공정 × 산업 × 권역)',
  comboUnknown: '확인 전',
  /** "접촉 5 · 성사 2 (40%)" */
  comboLine: (contacted: number, won: number, ratio: number | null) =>
    `접촉 ${contacted} · 성사 ${won}${ratio === null ? ' · 표본 부족' : ` (${Math.round(ratio * 100)}%)`}`,
  hintsTitle: '질문지 다듬기',
  hintsBadge: '손볼 만함 · 승인 전',
  hintsNote: '반영은 PM·거산이 질문 파일에서 정합니다. 자동으로 바뀌지 않습니다.',
  hintsEmpty: '표본 기준을 넘는 질문이 아직 없습니다.',
  hintKinds: {
    /** "한 답(보통)이 92% — 갈림이 가장 적은 질문" */
    SAME_ANSWER: (answer: string, share: number | null) =>
      `한 답(${answer})이 ${share === null ? '' : Math.round(share * 100)}% — 갈림이 가장 적은 질문`,
    UNKNOWN_MANY: (share: number | null) =>
      `미응답·미확인 비율이 ${share === null ? '' : Math.round(share * 100)}%로 가장 높은 질문`,
  },
  coachTitle: '영업 코치 제안의 효과',
  /** "코치 제안으로 넣은 일정 4건 → 그 뒤 진전 2건 (회사 3곳)" */
  coachLine: (applied: number, progressed: number, companies: number) =>
    `코치 제안으로 넣은 일정 ${applied}건 → 그 뒤 단계가 앞으로 가거나 성사 ${progressed}건 (회사 ${companies}곳)`,
  coachEmpty: '아직 영업 코치 제안으로 넣은 일정이 없습니다.',
} as const;

/** 영업 분석 그래프·기간 선택(#760, PM 요청 2026-11-15). 숫자는 서버 값 그대로이고 글자만 여기 둔다. */
export const analysisCharts = {
  pageTitle: '영업 분석',
  /** 기간 선택 칸 */
  periodLabel: '분석 기간',
  periodAll: '전체 기간',
  /** "2026년 9월 1일 ~ 11월 15일" — 해가 같으면 끝 날짜의 해를 뺀다. */
  periodRange: (from: string | null, to: string | null) => {
    const part = (iso: string, withYear: boolean) => {
      const [y, m, d] = iso.split('-').map(Number);
      return withYear ? `${y}년 ${m}월 ${d}일` : `${m}월 ${d}일`;
    };
    if (!from && !to) return '전체 기간';
    if (!from) return `처음 ~ ${part(to as string, true)}`;
    if (!to) return `${part(from, true)} ~ 오늘`;
    return `${part(from, true)} ~ ${part(to, from.slice(0, 4) !== to.slice(0, 4))}`;
  },
  presets: {
    ALL: '전체',
    DAYS_30: '최근 30일',
    MONTHS_3: '최근 3개월',
    THIS_MONTH: '이번 달',
    THIS_YEAR: '올해',
  },
  periodFrom: '시작일',
  periodTo: '끝일',
  periodApply: '적용',
  periodClose: '닫기',
  periodInvalid: '시작일이 끝일보다 뒤입니다.',
  /** 기간 모드의 기준 줄 */
  basisPeriod: (asOf: string | null, range: string, companyCount: number) =>
    [asOf ? `${asOf} 기준` : null, `${range} 안에 접촉한 회사 ${companyCount}곳`]
      .filter(Boolean)
      .join(' · '),
  periodRule:
    '기간 안의 접촉만 세고, 큰 단계는 기간 끝 날 기준입니다. 기간 전에 이미 성사·거절로 끝난 회사는 빠집니다.',
  olderExcludedPeriod: (count: number) =>
    `집계 기간 이전에 성사·거절된 기업 ${count}곳은 제외했습니다.`,
  /** 숫자 칸 */
  kpiContacted: '접촉한 회사',
  kpiInProgress: '진행 중',
  kpiWon: '성사',
  kpiLost: '거절',
  /** 완료 = 성사·거절로 끝난 곳(대시보드에서 옮겨 옴, 2026-11-16) */
  kpiDone: '완료',
  kpiDoneSub: (won: number, lost: number) => `성사 ${won}곳 · 거절 ${lost}곳`,
  unitCompany: '곳',
  kpiHold: (count: number) => `보류 ${count}곳`,
  kpiWonRatio: (percent: number) => `성사율 ${percent}%`,
  kpiSample: (count: number, min: number) => `표본 ${count}곳 · 비율은 ${min}곳부터`,
  kpiAvgToWon: (avg: number) => `성사까지 평균 ${avg}번 접촉`,
  kpiLostTop: (reason: string, count: number) => `가장 많은 이유: ${reason} ${count}곳`,
  kpiInProgressNote: '아직 끝나지 않은 회사',
  /** 그래프 */
  processChartTitle: '공정별 접촉·성사',
  seriesContacted: '접촉한 회사',
  seriesWon: '성사',
  donutTitle: '결과 나눔',
  donutCenter: '접촉한 회사',
  donutInProgress: '진행 중',
  donutHold: '보류',
  donutWon: '성사',
  donutLost: '거절',
  stepChartTitle: '세부 단계별 접촉',
  /** "이른 회사 3곳" */
  stepReached: (count: number) => `이른 회사 ${count}곳`,
  methodChartTitle: '연락 방법별 연결',
  /** "연결 2 / 시도 5" */
  methodValue: (reached: number, tried: number) => `연결 ${reached} / 시도 ${tried}`,
  lostChartTitle: '거절 사유 분포',
  chartEmpty: '집계할 기록이 없습니다.',
  /** 막대에 손을 올리면 보이는 글 */
  barTip: (label: string, series: string, value: number) => `${label} · ${series} ${value}곳`,
  countTip: (label: string, value: number, unit: string) => `${label} ${value}${unit}`,
  unitTimes: '번',
  tablesTitle: '상세 집계표',
  /**
   * #801(PM 지시 2026-11-16) 그림 위주 영업 분석: 깔때기 · 거절 이유 · 공정 × 산업 칸 · 회사별 타임라인.
   * 위의 숫자 칸·도넛·공정 막대 글은 그림이 바뀌어 쓰지 않지만 대응표는 더하기만 하므로 남겨 둔다.
   */
  funnelTitle: '어디서 빠지나',
  funnelStages: {
    CONTACTED: '접촉',
    REACHED: '연결',
    DEMAND: '수요 확인',
    QUOTE: '견적·샘플',
    WON: '성사',
  },
  /** 단계 사이 화살표 글: "67% 넘어감" — 표본이 기준보다 적으면 비율 대신 "표본 적음" */
  funnelPass: (percent: number) => `${percent}% 넘어감`,
  funnelSmall: '표본 적음',
  /** "여기서 멈춤 4곳 · 거절 2(가격 1 · 납기 1) · 보류 1 · 진행 중 1" */
  funnelStopped: (count: number) => `이 단계에서 진행이 멈춘 기업 ${count}곳`,
  funnelLost: (count: number, reasons: string) =>
    reasons ? `거절 ${count}(${reasons})` : `거절 ${count}`,
  funnelHold: (count: number) => `보류 ${count}`,
  funnelOpen: (count: number) => `진행 중 ${count}`,
  funnelNote:
    '회사마다 기록으로 이른 가장 먼 단계로 셉니다. 거절·보류로 끝난 회사는 그때 머문 단계에서 멈춘 것으로 봅니다.',
  gridTitle: '공정·산업별 영업 성과',
  /** #1057 접어 둔 성과 표의 제목 줄. */
  gridFold: (processes: number, industries: number) =>
    `공정·산업별 영업 성과 보기 · 공정 ${processes}개 · 산업 ${industries}개`,
  /** 칸 글 두 줄: "3곳" / "성사 1" */
  gridContacted: (contacted: number) => `${contacted}곳`,
  gridWon: (won: number) => `성사 ${won}`,
  gridRate: (percent: number) => `성사율 ${percent}%`,
  gridCorner: '공정 ↓ · 산업 →',
  gridNote: (min: number) =>
    `접촉 기업이 ${min}곳 미만인 조합은 성사율을 표시하지 않습니다. 기업에 공정·산업이 여러 개 등록된 경우 조합별로 집계합니다.`,
  gridTip: (process: string, industry: string, contacted: number, won: number) =>
    `${process} × ${industry} · 접촉 ${contacted}곳 · 성사 ${won}곳`,
  timelineTitle: '회사별로 어디서 멈췄나',
  timelineReached: '연결됨',
  timelineNotReached: '미연결',
  timelineStep: '단계가 올라간 날',
  /** 점에 손을 올리면: "10/20 전화 · 부재" */
  timelineTip: (day: string, method: string | null, result: string | null, step: string | null) =>
    [day, method, result, step ? `→ ${step}` : null].filter(Boolean).join(' · '),
  timelineMore: (count: number) => `모두 보기 (${count}곳)`,
  timelineLess: '접기',
  timelineBefore: '흐린 점은 선택한 기간 이전의 기록을 나타냅니다.',
  /** 표 접기 */
  tablesToggle: '상세 집계표 보기',
  activityTrendTitle: '영업 추세',
} as const;

/**
 * #972 영업 분석 숫자 카드 4칸(PM 결정 2026-11-27: #801에서 "겹친다"고 뺐던 칸을 새 시안대로 다시 둔다).
 * 숫자는 분석 응답의 합계(회사를 한 번씩 센 값) 그대로이고 고른 기간을 따른다. 보조 글도 응답에 있는 값으로만 만든다.
 */
export const analysisNumberCardTexts = {
  groupLabel: '접촉 · 진행 중 · 성사 · 거절 회사 수',
  contacted: '접촉',
  inProgress: '진행 중',
  won: '성사',
  lost: '거절',
  unit: '곳',
  /** 접촉 보조 글(기간을 고르지 않았을 때만): 월별 추세의 이번 달 값. 예: "이번 달 8곳" */
  thisMonth: (count: number) => `이번 달 ${count}곳`,
  /** 진행 중 보조 글: 진행 중인 회사가 가장 많이 머문 세부 단계. 예: "수요 확인 단계 3곳" */
  openStep: (step: string, count: number) => `${step} 단계 ${count}곳`,
  /** 성사 보조 글(기간을 고르지 않았을 때만): 성사·거절을 세는 범위. 예: "최근 365일" */
  closedWindow: (days: number) => `최근 ${days}일`,
  /** 거절 보조 글: 보류는 거절에 넣지 않고 따로 센다. 예: "보류 2곳 별도" */
  holdApart: (count: number) => `보류 ${count}곳 별도`,
} as const;

/** #972 영업 분석 새 톤에서 더한 글자. */
export const analysisToneTexts = {
  /** 깔때기에서 회사가 가장 많이 멈춘 단계 옆 꼬리표(요약 문장·말풍선과 같은 단계). */
  funnelMostStopped: '가장 많이 멈춤',
  /** [기록에서 배우기] 자세한 카드 묶음의 화면 읽기용 이름. */
  patternDetails: '영업 기록 패턴 상세',
} as const;

// 추천 목록의 묶음. 코드는 계약 C0 contactBucket·bucketBasis 그대로다.
// 근거 상태 묶음(#675, PM 결정 2026-11-13): 근거 있음 → 근거 조금 → 홈페이지 없음 → 조사 전 → 끝난 회사.
// 세 묶음(#610)의 NOW·CHECK·LATER와 옛 이유 값은 서버가 더는 내보내지 않지만 글자는 남겨 둔다.
const contactBucketTitles = {
  EVIDENCE_READY: '근거 있음',
  EVIDENCE_SOME: '근거 조금',
  NO_HOMEPAGE: '홈페이지 없음',
  NOT_RESEARCHED: '조사 전',
  CLOSED: '끝난 회사',
  NOW: '지금 연락할 곳',
  CHECK: '확인 필요',
  LATER: '나중',
} as const;
export const contactBuckets = {
  titles: contactBucketTitles,
  /** 묶음이 바뀌는 자리의 제목. 예: "근거 있음 30곳" */
  title: (bucket: keyof typeof contactBucketTitles, count: number) =>
    `${contactBucketTitles[bucket]} ${count}곳`,
  /** 카드가 일부만 실린 묶음의 제목(#719, 공정별 묶음 보기). 예: "홈페이지 없음 35곳 (22곳만 보임)" */
  titlePartial: (bucket: keyof typeof contactBucketTitles, count: number, shown: number) =>
    `${contactBucketTitles[bucket]} ${count}곳 (${shown}곳만 보임)`,
  /** 카드 꼬리표: 공정 적합도 하나(#675). 끝난 회사가 아닌 카드에 보인다. 적합도가 없으면 안 보인다. */
  fit: { HIGH: '적합도 상', MEDIUM: '적합도 중', LOW: '적합도 하' },
  /** #793: 홈페이지로 다시 정해 처음(생산품 기준)보다 오르거나 내렸을 때 꼬리표 뒤에 붙는 화살표. 예: "적합도 상 ↑" */
  fitMoved: (fit: string, up: boolean) => `${fit} ${up ? '↑' : '↓'}`,
  /** 그 묶음에 든 이유. 카드에는 끝난 회사의 이유(앞 네 줄)만 꼬리표로 보인다. */
  basis: {
    EXCLUDED_OPINION: '제외',
    REQUIRED_FAILED: '필수조건 탈락',
    EXISTING_CUSTOMER: '거래 중',
    CLOSED_OR_HOLD: '성사·거절·보류',
    EVIDENCE_ENOUGH: '근거 충분',
    EVIDENCE_FEW: '근거 적음',
    HOMEPAGE_ONLY: '홈페이지만 확인',
    HOMEPAGE_NOT_FOUND: '공식 홈페이지 미확인',
    RESEARCH_NOT_RUN: '조사 전',
    IN_PROGRESS: '접촉 진행 중',
    NEED_CHECK_OPINION: '검토 중',
    REQUIRED_PENDING: '필수조건 확인 전',
    OWN_PLATING: '표면처리 직접 여부 확인',
    NOT_EVALUATED_HIGH_FIT: '평가 전 · 적합도 상',
    NOT_EVALUATED_LOWER_FIT: '평가 전 · 적합도 낮음',
    EVIDENCE_RECHECK: '핵심 근거 재확인',
    REQUIRED_PASSED: '필수조건 통과',
    MONITOR: '지켜보기',
  },
  /** 카드의 조정 이유 줄 이름. */
  adjustRow: '순서 조정',
  /**
   * 조정 이유 한 줄. 예: "같은 공정·산업(아연도금 · 자동차 부품)에서 최근 12개월 성사 2곳 → 위로",
   * "…거절 3곳(수요 없음) → 아래로". 성사·거절 가운데 0곳인 쪽은 적지 않는다.
   */
  adjustLine: (adjust: {
    level: number;
    processName: string;
    industry: string;
    wonCount: number;
    lostCount: number;
    lostReasons: string[];
    windowDays: number;
  }) => {
    const months = Math.round((adjust.windowDays / 365) * 12);
    const period = months >= 1 ? `최근 ${months}개월` : `최근 ${adjust.windowDays}일`;
    const counts = [
      adjust.wonCount > 0 ? `성사 ${adjust.wonCount}곳` : null,
      adjust.lostCount > 0
        ? `거절 ${adjust.lostCount}곳${adjust.lostReasons.length > 0 ? `(${adjust.lostReasons.join('·')})` : ''}`
        : null,
    ].filter((part) => part !== null);
    return `같은 공정·산업(${adjust.processName} · ${adjust.industry})에서 ${period} ${counts.join(' · ')} → ${adjust.level > 0 ? '위로' : '아래로'}`;
  },
} as const;

/**
 * 상세 화면을 읽는 보고서처럼(#674, PM 결정 2026-11-13): 위는 읽기(진행 막대·한눈에·1~3번 구역), 아래는 적는 곳.
 * 여기에는 새로 생긴 틀 문구만 둔다. 값은 서버 응답에서 온다.
 */
export const detailReport = {
  /** 맨 위 단계 진행 막대. 끝 칸 "성사"는 큰 단계 이름(outcomeStatusLabels.WON)과 같은 말이다. */
  progress: {
    title: '영업 단계',
    won: '성사',
    /** 큰 단계 띠(#759): 거절로 끝난 회사의 마지막 칸. "거절 (가격)" — 이유가 없으면 "거절" */
    bandLost: (reason: string | null) => `거절${reason ? ` (${reason})` : ''}`,
    /** 큰 단계 띠를 읽어 주는 글: "큰 단계: 접촉" */
    bandAria: (label: string) => (label ? `큰 단계: ${label}` : '큰 단계'),
    /** "지금 (11/12부터)" */
    now: (since: string | null) => (since ? `지금 (${since}부터)` : '지금'),
    noContact: '아직 접촉 기록이 없습니다',
    /** "✕ 거절 (가격)" — 이유가 없으면 "✕ 거절" */
    lost: (reason: string | null) => `✕ 거절${reason ? ` (${reason})` : ''}`,
    hold: '⏸ 보류',
    wonDone: '✓ 성사',
    /** 점마다 화면 낭독·마우스 올림 글: "수요 확인 — 지금 단계" */
    stateText: { done: '지나온 단계', current: '지금 단계', todo: '아직' },
    dot: (label: string, state: string) => `${label} — ${state}`,
    /** 막대 전체를 글로: "6단계 중 3단계 수요 확인 (11/12부터)" */
    ariaCurrent: (total: number, index: number, label: string, since: string | null) =>
      `${total}단계 중 ${index}단계 ${label}${since ? ` (${since}부터)` : ''}`,
    ariaNoContact: (total: number) => `${total}단계 중 시작 전 · 아직 접촉 기록이 없습니다`,
    ariaWon: (total: number) => `${total}단계 모두 지나 성사`,
    ariaLost: (total: number, index: number, label: string | null, reason: string | null) =>
      `${total}단계 중 ${label ? `${index}단계 ${label}에서` : '시작 전에'} 거절${reason ? ` (${reason})` : ''}`,
    ariaHold: (total: number, index: number, label: string | null) =>
      `${total}단계 중 ${label ? `${index}단계 ${label}에서` : '시작 전에'} 보류`,
    /** "다음 일정: 11/20 견적 보내기" */
    nextSchedule: (date: string, note: string | null) =>
      `다음 일정: ${date}${note ? ` ${note}` : ''}`,
  },
  /** "한눈에" 상자. 다섯 묶음의 줄 머리말과, 값이 없을 때의 짧은 말. */
  glance: {
    title: '기업 개요',
    company: '어떤 회사',
    fit: '거산과 맞는 점',
    evidence: '근거 상태',
    check: '확인할 것',
    sales: '영업 상태',
    notResearched: '아직 조사 전',
    highlights: '특징',
    process: '공정',
    material: '소재',
    industry: '산업',
    distance: '거리',
    confirmed: '확정',
    aiProposal: 'AI 제안',
    pending: '확인 전',
    /**
     * "거산과 맞는 점"의 상태 표시(PM 지시 2026-11-13): 사람이 확인한 값은 초록 ✓ "확인됨"(소재는 ✓ "통과"),
     * AI가 제안만 한 값은 회색 ○ "AI 제안 · 확인 전". 전의 "· 확정"·"· 통과" 글자를 이 표시로 바꿨다.
     */
    markConfirmed: '확인됨',
    markAi: 'AI 제안 · 확인 전',
    /**
     * #677(PM 결정 2026-11-13): 사람이 확정한 공정이 있는데 AI가 다른 공정을 제안했을 때 공정 줄 아래에 보인다.
     * 확정 값은 저절로 바뀌지 않는다. [확정 값 유지]는 그 제안을 물리치고, [○○도 추가]는 확정 공정에 더한다.
     */
    difference: {
      tag: 'AI는 다르게 봄',
      /** "AI 새 제안: 니켈도금 · 확정 값: 아연도금" */
      line: (proposed: string, confirmed: readonly string[]) =>
        `AI 새 제안: ${proposed} · 확정 값: ${confirmed.join(', ')}`,
      keep: '확정 값 유지',
      /** "니켈도금도 추가" */
      add: (proposed: string) => `${proposed}도 추가`,
      pickStaffFirst: '항목을 선택하려면 먼저 담당자를 선택해 주세요.',
      failed: '저장하지 못했습니다.',
    },
    markConfirmedAria: (text: string) => `${text} (사람이 확인한 값)`,
    markAiAria: 'AI 제안 · 확인 전 (사람이 확인하기 전)',
    /** "외 1개" */
    moreCount: (rest: number) => `외 ${rest}개`,
    /** AI가 제안한 공정 이름들: "아연도금, 아노다이징, 흑착색 외 2개" */
    processProposedNames: (shown: readonly string[], rest: number) =>
      `${shown.join(', ')}${rest > 0 ? ` 외 ${rest}개` : ''}`,
    /** "아연도금(전기아연도금) · 확정 외 1개" */
    processConfirmed: (name: string, rest: number) =>
      `${name} · 확정${rest > 0 ? ` 외 ${rest}개` : ''}`,
    /** "확인 전 · AI 제안 5개(아연도금, 아노다이징, 흑착색 외 2개)" */
    processProposed: (count: number, shown: readonly string[], rest: number) =>
      `확인 전 · AI 제안 ${count}개${shown.length > 0 ? `(${shown.join(', ')}${rest > 0 ? ` 외 ${rest}개` : ''})` : ''}`,
    /** "철 · 통과" */
    materialLine: (material: string, result: string | null) =>
      result ? `${material} · ${result}` : material,
    /** "기계·설비 · 확정" / "기계·설비 · AI 제안" */
    industryLine: (names: readonly string[], source: string) => `${names.join(', ')} · ${source}`,
    /** "근거 5건" / "근거 없음" */
    evidenceCount: (count: number) => (count > 0 ? `근거 ${count}건` : '근거 없음'),
    homepageFound: '홈페이지 있음',
    homepageNotFound: '공식 홈페이지 미확인',
    /** #793: 조사가 홈페이지를 닫힌 것으로 봤을 때. 예: "홈페이지 닫힘 (호스팅 만료)" */
    homepageClosed: (reason: string) => `홈페이지 닫힘 (${reason})`,
    homepageNone: '홈페이지 없음',
    researchRunning: '조사 중',
    /** 낱말(공정·소재·근거 부족) 뒤에 이름 그대로 보이는 조건 앞 3개 + "외 n개". 카드 "확인할 것" 줄과 같은 조립이다. */
    checkWords: (words: readonly string[], names: readonly string[]) =>
      `${[...words, ...names.slice(0, 3)].join(' · ')}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''}`,
    checkNone: '지금 확인할 것 없음',
    /** 낱말은 없는데 아래 "2. 통화에서 확인할 것"에 줄이 있을 때(#691). */
    /** #847: 오른쪽 영업 코치 칸 "확인사항"과 같은 줄 수. */
    checkCallCount: (count: number) => `확인사항 ${count}가지`,
    /** "마지막 접촉 11/12" */
    lastContact: (date: string) => `마지막 접촉 ${date}`,
    phone: '대표번호',
    mapLabel: '지도',
  },
  /** "1. 왜 이 회사인가" */
  why: {
    pickReason: 'AI 선정 근거',
    reason: '추천 근거',
    factory: '공장 등록 정보',
    otherEvidence: '그 밖의 근거 자료',
    evidenceTitle: '근거 자료',
    noEvidenceYet:
      '조사된 근거 자료가 없습니다. [AI 재조사]를 선택하면 홈페이지에서 근거를 확인합니다.',
    evidenceListLabel: (line: string) => `근거 자료: ${line}`,
    /** #803 근거 표: 줄 오른쪽 접힌 근거 "근거 3건". */
    evidenceCount: (n: number) => `근거 ${n}건`,
    /** #803 근거 표: 그 줄 근거 가운데 가장 높은 출처 등급 "등급 B". */
    bestGrade: (grade: string) => `등급 ${grade}`,
    /** #803: 바로 위 근거와 출처가 같으면 주소를 다시 쓰지 않는다. */
    sameSource: '같은 출처',
  },
  /** "2. 통화에서 확인할 것" — 읽기만 한다. 적는 것은 아래 "기록 남기기"에서. */
  call: {
    hint: '통화·방문 때 물어볼 것입니다. 들은 답은 아래 "기록 남기기"의 추가 확인 질문과 한 줄 메모에 적습니다.',
    listLabel: '통화에서 확인할 것 목록',
    empty: '지금 확인할 것이 없습니다.',
    /** 꼬리 질문 파일에 같은 질문이 없을 때 쓰는 말. */
    materialQuestion: '부품 소재가 무엇인가요?',
    processFallback: '어떤 공정을 맡길 수 있나요?',
    industryFallback: '어느 산업인가요?',
    /** 줄 앞 낱말: "소재 — 부품 소재가 무엇인가요?" */
    topic: { process: '공정', material: '소재', industry: '산업' },
    nextAction: '후속 조치',
    checked: (name: string, date: string) => `✓ 확인함 — ${name} · ${date}`,
    checkedPlain: '✓ 확인함',
    /** "▸ 아직 근거·자료가 없는 항목 4개 보기" */
    gapHead: (count: number, open: boolean) =>
      `${open ? '▾' : '▸'} 아직 근거·자료가 없는 항목 ${count}개 ${open ? '접기' : '보기'}`,
    gapListLabel: '근거·자료가 없는 항목 목록',
    /**
     * #847(PM 결정 2026-11-17): 오른쪽 영업 코치 칸의 "확인사항". 주제 4묶음으로 나누고 줄마다 짧은 요약 + 체크칸.
     * 체크는 통화 중 화면에서만(저장 안 함, 새로고침하면 풀림).
     */
    groups: {
      prep: '지난 통화에서 이어서',
      company: '회사 확인',
      demand: '수요·진행',
    },
    /** "지난 통화에서 이어서 · 11/15" */
    prepGroup: (date: string) => `지난 통화에서 이어서 · ${date}`,
    /** 줄 요약(질문 파일에 짧은 말이 없을 때): 공정·소재·산업 확인 줄. */
    short: { process: '맡길 공정', material: '부품 소재', industry: '어느 산업인지' },
    checkLabel: (text: string) => `확인: ${text}`,
  },
  /** "3. 점수 자세히 보기" 제목 줄 요약과 그 안으로 옮긴 AI 점수 입력 제안. */
  scores: {
    /** "참고 72점 · 8항목 중 5항목 근거 있음" */
    summary: (scoreText: string, total: number, withEvidence: number) =>
      `${scoreText} · ${total}항목 중 ${withEvidence}항목 근거 있음`,
    before: '평가 전',
    /** (바뀜 #744) "AI 점수 입력 제안" → "근거로 낸 점수 단계". 글자만 바꿨다. */
    proposalsTitle: '근거로 낸 점수 단계',
    proposalsHint:
      '맞으면 [확정]을 선택하고 다르면 [수정]에서 단계를 선택해 주세요. 저장하면 점수를 다시 계산합니다.',
  },
  /** 읽는 곳과 적는 곳을 가르는 줄. */
  writeDivider: '여기부터 적는 곳',
} as const;

/**
 * 회사별 보고서(#565, PM 결정 2026-11-14): 상세의 [보고서]로 여는 인쇄용 한 쪽 화면.
 * 상세 응답에 저장된 값만 쓰고 AI를 다시 부르지 않는다. 영업 메모·대표번호·직접 적은 답 글은 넣지 않는다.
 * 여기에는 틀 문구만 둔다. 코드값의 쉬운 말은 위의 기존 대응표를 그대로 쓴다.
 */
export const companyReport = {
  /** 상세 화면의 링크 글. */
  link: '보고서',
  linkHint: '인쇄용 1쪽 보고서를 엽니다. 영업 메모와 대표번호는 제외됩니다.',
  pageTitle: '회사별 보고서',
  /** 첫 줄 표시. */
  internal: '내부용 · 거산 확인 전',
  /** "만든 날 2026-11-14 · 저장된 값 그대로(AI를 다시 부르지 않음)" */
  madeAt: (date: string) => `만든 날 ${date} · 저장된 값 그대로(AI를 다시 부르지 않음)`,
  print: '인쇄 · PDF로 저장',
  backToDetail: '상세로 돌아가기',
  loadError: '보고서를 만들 값을 불러오지 못했습니다',
  notFound: '기업을 찾을 수 없습니다. 목록에서 다시 선택해 주세요.',
  questionsFailed:
    '추가 확인 질문 문구를 불러오지 못해, 아직 답이 없는 추가 확인 질문은 이 보고서에 빠져 있습니다.',
  /** 값이 없는 칸. 지어내지 않고 이 말로 둔다. */
  needCheck: '확인 필요',
  aiProposal: 'AI 제안 · 확인 전',
  confirmed: '확인됨',
  sections: {
    glance: '1. 기업 개요',
    scores: '2. 점수 8항목',
    evidence: '3. 근거',
    questions: '4. 확인 질문과 지금까지의 답',
    sales: '5. 영업 단계와 다음 일정',
    direction: '6. 영업 방향',
  },
  /** (#742) 영업 코치 피드백 가운데 담당자가 [보고서에 남기기]로 고른 줄만 싣는다(메모는 싣지 않는다). */
  direction: {
    none: '남긴 피드백이 없습니다.',
    mark: 'AI 코치 피드백 · 담당자가 확인하고 저장',
    /** (#750) "다음 통화에 물어볼 것 (2026-11-15)" */
    nextCall: (at: string | null) => (at ? `다음 통화 확인 사항 (${at})` : '다음 통화 확인 사항'),
  },
  glance: {
    name: '회사',
    item: '검토 대상',
    address: '주소',
    homepage: '홈페이지',
    intro: '한 줄 소개',
    fit: '적합도',
    pickReason: 'AI 선정 근거',
    reason: '추천 근거',
    process: '공정',
    industry: '산업',
    score: '점수',
  },
  scores: {
    none: '점수 전 · 확인 필요',
    columns: { label: '항목', weight: '배점', score: '점수', state: '상태' },
  },
  evidence: {
    none: '저장된 근거가 없습니다 · 확인 필요',
    source: '출처',
    /** "2026-10-18" 앞에 붙는 말. 보고서의 날짜는 연도까지 적는다(#719). */
    date: (date: string) => `자료 날짜 ${date}`,
  },
  questions: {
    knownTitle: '지금까지 들은 답',
    knownNone: '아직 들은 답이 없습니다.',
    askTitle: '방문·통화 때 물을 것',
    askNone: '지금 물을 것이 없습니다.',
    /** 직접 적은 답 글은 싣지 않고 답한 날만 적는다. "답 적음 · 2026-11-06 (글은 상세 화면에서)" */
    answered: (date: string | null) => `답 적음${date ? ` · ${date}` : ''} (글은 상세 화면에서)`,
    /** "아직 값이 없는 점수 항목: 소재와 보유 공정 일치 · 납품실적" */
    missingScores: (labels: readonly string[]) => labels.join(' · '),
    missingScoresTopic: '값이 없는 점수 항목',
    missingBasicsTopic: '값이 없는 회사 기본 정보',
  },
  sales: {
    stage: '영업 단계',
    step: '세부 단계',
    lostReason: '거절 이유',
    contacts: '접촉',
    lastContact: '마지막 접촉',
    nextSchedule: '다음 일정',
    /**
     * (#730) 일정 칸의 값. 할 일 글은 싣지 않으므로(#565) 날짜 뒤에 쉬운 말을 붙인다: "2026-11-20 다음 연락".
     * 오늘보다 앞선 날짜면 "놓친 일정 2026-11-12"(대시보드 "놓친 일정"과 같은 말).
     */
    nextScheduleUpcoming: (date: string) => `${date} 다음 연락`,
    nextScheduleMissed: (date: string) => `기한 경과 일정 ${date}`,
    none: '없음',
    stepNone: '없음',
    /** "수요 확인 (2026-11-12부터)" — 보고서는 연도까지 적는다(#719). */
    stepSince: (label: string, since: string | null) => (since ? `${label} (${since}부터)` : label),
  },
} as const;

/**
 * 회사별 보고서 새 모양(#972, PM이 고른 시안 2026-11-27)에서 더한 틀 문구.
 * 값의 쉬운 말(단계·상태·출처)은 위의 기존 대응표를 그대로 쓰고, 여기에는 새 자리의 글자만 둔다.
 * 점수 항목 이름·배점은 응답에서 온다(여기에 적지 않는다).
 */
export const reportView = {
  /** 맨 위 줄. "← 상세로 돌아가기" */
  back: (label: string) => `← ${label}`,
  expandAll: '근거 설명 모두 펼치기',
  /** (#974) 6. 영업 방향 제목 줄 오른쪽 링크. 보고서에는 입력 칸이 없고, 상세의 영업 코치에서 저장한 줄이 쌓인다. */
  directionLink: '상세에서 기록 남기기 →',
  collapseAll: '근거 설명 모두 접기',
  /** 인쇄한 종이 맨 위 줄. "회사별 보고서 — A정밀 · 밸브 바디 아노다이징" */
  printHead: (pageTitle: string, title: string) => `${pageTitle} — ${title}`,
  /** 맨 아래 줄. "거산 영업지원 · 내부용 · 고객 제출용 아님" */
  footer: (internalOnly: string) => `거산 영업지원 · ${internalOnly}`,
  /** 왼쪽 목차. 누르면 그 묶음으로 간다. */
  toc: {
    title: '이 보고서',
    glance: '기업 개요',
    scores: '점수 8항목',
    evidence: '근거',
    questions: '확인 질문',
    sales: '영업 단계',
    direction: '영업 방향',
  },
  glance: {
    /** 회사 이름 아래 줄. "검토 대상 · 볼트·너트 전기아연도금" */
    item: (label: string, item: string) => `${label} · ${item}`,
    fitAndReason: '적합도 · 선정 근거',
    processConfirmed: '공정 확인됨',
    /** 한눈에 칸 가운데 값이 없는 칸 수. "확인 필요 2" */
    needCheckCount: (label: string, count: number) => `${label} ${count}`,
    /** 큰 숫자 뒤. " / 100" (배점의 합은 응답의 항목 배점을 더한 값) */
    outOf: (max: number) => ` / ${max}`,
    /** 점수 전인 회사의 큰 숫자 자리. */
    noScore: '--',
    /** 동그라미를 읽어 주는 글. "점수 100점 가운데 77점" */
    ringAria: (score: number, max: number) => `점수 ${max}점 가운데 ${score}점`,
    ringAriaNone: '평가 전',
    /** 상태별 항목 수 한 줄의 한 토막. "확인 6" */
    stateCount: (label: string, count: number) => `${label} ${count}`,
    /** 놓친 일정 알림 줄의 뒤쪽. "2026-11-10 · 다음 일정을 다시 잡아 주세요" */
    missedHint: (date: string) => `${date} · 다음 일정을 다시 등록해 주세요.`,
  },
  reasonTitle: '추천 근거 한 줄',
  scores: {
    hint: '항목을 선택하면 근거가 표시됩니다. 인쇄본에는 모든 근거가 포함됩니다.',
    /** 점수 / 배점. "25 / 25"의 뒤쪽. */
    ofWeight: (weight: number) => ` / ${weight}`,
    total: '합계',
    earned: '점수를 받은 항목',
    earnedCount: (count: number) => `${count}개`,
    biggestGap: '가장 크게 비는 곳',
    /** "유사 산업·부품 납품실적 (0 / 15)" */
    gap: (label: string, score: number, weight: number) => `${label} (${score} / ${weight})`,
  },
  evidence: {
    /** "원문 인용 9개" */
    count: (count: number) => `원문 인용 ${count}개`,
    filterAria: '근거 분류 필터',
    all: '전체',
    /** 거르기 단추 글자. "제품 4" */
    chip: (label: string, count: number) => `${label} ${count}`,
    /** 근거가 무엇에 대한 것인지(응답의 근거 묶음 코드). 표에 없는 코드는 코드 그대로 보인다. */
    groups: {
      PRODUCT: '제품',
      MATERIAL: '소재',
      PURPOSE: '처리 목적',
      SIGNAL: '회사 소식',
      REQUIREMENT: '요구 조건',
      OTHER: '그 밖',
    } as Record<string, string>,
  },
  questions: {
    knownHint: '접촉 기록에서 질문에 답하면 여기에 쌓입니다.',
    /** 체크하지 않은 줄 수. "5개 남음" */
    left: (count: number) => `${count}개 남음`,
    checkHint: '물어본 것은 체크해 두세요 · 체크는 이 브라우저에만 기억됩니다',
  },
  sales: {
    /** 접촉 칸의 큰 글자. "3회", 접촉이 없으면 "없음" */
    contactTotal: (total: number) => (total === 0 ? '없음' : `${total}회`),
    /** 접촉 칸의 작은 글자. "(전화 2 · 방문 1)" — 0회인 방법은 뺀다. */
    contactParts: (call: number, email: number, visit: number) => {
      const parts = [
        call > 0 ? `전화 ${call}` : '',
        visit > 0 ? `방문 ${visit}` : '',
        email > 0 ? `메일 ${email}` : '',
      ].filter(Boolean);
      return parts.length > 0 ? `(${parts.join(' · ')})` : '';
    },
    missed: '기한 경과 일정',
    upcoming: '다음 연락',
  },
} as const;

/** 상세 "회사 소개 · 산업군" 칩(#646): AI 제안을 [확정]하거나 [고치기]로 바꾼다. */
export const industryChips = {
  title: '회사 소개 · 산업군',
  none: '산업 미확정',
  /** 사람이 확인하기 전의 값 옆에 붙는 말. 예: "자동차 부품 (AI 제안)". */
  aiMark: '(AI 제안)',
  aiAria: (name: string) => `${name} (AI 제안 · 사람이 확인하기 전)`,
  confirmedAria: (name: string) => `${name} (사람이 확인한 값)`,
  source: { STAFF: '담당자 확정', CASE_FILE: '사례 파일 값' },
  confirm: '확정',
  edit: '수정',
  save: '저장',
  cancel: '취소',
  groupLabel: '기업 산업군 선택',
  /** AI 제안일 때의 안내([확정]·[고치기]가 둘 다 보인다). */
  hint: '맞으면 [확정]을 선택하고 다르면 [수정]에서 변경해 주세요. 확정한 값은 영업 분석에 반영합니다.',
  /** 이미 사람이 확인한 값(사례 파일·담당자 확정)일 때의 안내(#719). [고치기]만 보인다. */
  hintConfirmed: '등록된 산업군이 다르면 [수정]에서 변경해 주세요.',
  /** 산업군 값이 없을 때의 안내(#719). [고치기]만 보인다. */
  hintNone: '[수정]에서 산업군을 선택해 주세요.',
  editHint: (max: number) => `산업군은 ${max}개까지 고를 수 있습니다.`,
  pickStaffFirst: '산업군을 변경하려면 담당자를 선택해 주세요.',
  noOptions: '산업군 목록을 불러오지 못해 고칠 수 없습니다.',
  saveFailed: '산업군을 저장하지 못했습니다.',
} as const;

/** 영업 비서(#680): 대시보드 질문 칸과 상세 [통화 준비]. 💰 = 돈이 드는 단추. */
export const assistantTexts = {
  askLabel: '영업 기록에 질문',
  askPlaceholder: '예: 가격 때문에 거절된 회사는? / 이번 주에 연락할 회사는?',
  askButton: '묻기',
  /** (#981) 질문 칸 위 안내 말풍선. 화면마다 무엇을 바탕으로 답하는지 한 줄. */
  intro: {
    DASHBOARD: '일정과 영업 기록을 바탕으로 답합니다. 질문을 입력해 주세요.',
    LIST: '화면에 보이는 후보와 영업 기록을 바탕으로 답합니다. 질문을 입력해 주세요.',
    BOOKMARKS: '관심 기업의 영업 기록을 바탕으로 답합니다. 질문을 입력해 주세요.',
    ANALYSIS: '영업 분석표와 영업 기록을 바탕으로 답합니다. 질문을 입력해 주세요.',
    OTHER: '영업 기록을 바탕으로 답합니다. 질문을 입력해 주세요.',
  },
  /**
   * (#981) 화면별 예시 질문 단추 세 개. 누르면 질문 칸에 글만 채운다(보내지 않음, 비용 없음).
   * 지금 AI가 받는 자료(단계 · 접촉 날짜 · 일정 · 거절 이유 · 후보의 지역·적합도·거리)로 답할 수 있는 질문만 둔다.
   */
  examplesLabel: '예시 질문',
  examples: {
    DASHBOARD: [
      '이번 주에 연락할 회사는?',
      '놓친 일정이 있는 회사는?',
      '방문 길에 같이 들를 곳은?',
    ],
    LIST: [
      '가까운 후보부터 알려 주세요.',
      '적합도가 높은 후보를 알려 주세요.',
      '먼저 연락할 후보 3곳은?',
    ],
    BOOKMARKS: ['오래 연락 안 한 회사는?', '일정이 지난 회사는?', '견적·샘플에서 멈춘 회사는?'],
    ANALYSIS: ['가장 많은 거절 이유는?', '성사가 많은 공정은?', '가격 때문에 거절된 회사는?'],
  },
  asking: 'AI가 답을 쓰는 중입니다…',
  askFailed: '답을 받지 못했습니다.',
  /** 영업 기록 전용 스위치나 전체 AI 스위치가 꺼져 있을 때 질문 칸 대신 보이는 한 줄. */
  disabled: '영업 기록의 AI 전송 설정이 비활성화되어 있습니다.',
  pickStaffFirst: '질문하려면 담당자를 선택해 주세요.',
  aiMark: 'AI 답변 · 검토 필요',
  sourcesLabel: '근거 회사:',
  sourcesNone: '근거로 든 회사가 없습니다.',
  /** "12곳 가운데 10곳만 보았습니다" */
  partial: (total: number, included: number) => `${total}곳 가운데 ${included}곳만 보았습니다.`,
  /** 오늘 정리(#743): "오늘 확인할 것" 칸 맨 위. 하루 한 번 AI가 쓴다. */
  dailyTitle: '오늘의 영업 요약',
  dailyMark: 'AI가 쓴 글 · 확인 필요',
  dailyLoading: 'AI가 영업 요약을 작성하는 중입니다…',
  dailyFailed: '영업 요약을 받지 못했습니다.',
  // #1044 오늘 정리의 "먼저 할 일" 덧줄 머리.
  dailyReasonLabel: '이유',
  dailyOpenerLabel: '첫마디',
  /** 신규 거래처 찾기(#774)에서는 아직 연락 안 한 후보 표도 함께 보낸다. */
  askPlaceholderList: '예: 아산 아연도금 적합도 상·중 가운데 가까운 곳은?',
  /** 긴 답은 앞 몇 줄만 보이고 [더 보기]로 편다(#774). */
  answerMore: '더 보기',
  answerLess: '접기',
  /** 답 아래 할 일 제안(#774). AI가 저장하지 않고 담당자가 [넣기]를 눌러야 일정에 들어간다. */
  suggestionsTitle: '할 일 제안',
  suggestionsHint: '[일정 등록]을 누르면 해당 기업의 다음 일정으로 저장됩니다.',
  putIn: '일정 등록',
  putDone: '일정 등록 완료',
  putSame: '동일한 일정이 이미 등록되어 있습니다.',
  /** "11/20(금) 통화 → 11/18(화) 방문으로 바꿀까요?" (to에 붙는 조사는 화면이 고른다) */
  putConfirm: (from: string, toWithParticle: string) => `${from} → ${toWithParticle} 바꿀까요?`,
  putChange: '바꾸기',
  putKeep: '기존 일정 유지',
  putFailed: '일정을 등록하지 못했습니다.',
} as const;

/**
 * 메모 읽기(#720, PM 결정 2026-11-14): 메모를 저장하면 AI가 읽고 정리해 "제안"으로 보인다.
 * 이름은 이 PC 안에만 남고 AI에는 직함과 내용만 간다. 담당자가 [반영]을 눌러야 값이 바뀐다.
 */
export const memoReadTexts = {
  /** 메모 칸 아래 안내(PM 결정 문구). 뒤 문장은 영업 기록 스위치가 켜져 있을 때만 붙인다. */
  nameHint: '사람은 직함과 함께 적어 주세요(예: 김 과장).',
  nameHintAi: '사람은 직함과 함께 적어 주세요(예: 김 과장). 이름은 AI로 보내지 않습니다.',
  /** 스위치가 켜져 있을 때 메모 칸 안내의 앞부분("이 메모는 외부로 나가지 않습니다"를 뺀 것). */
  noteHintAi: '메모는 추가 등록만 가능하며 수정하거나 삭제할 수 없습니다.',
  memoLineHintAi: '질문에 없는 이야기만 짧게 적어 주세요.',
  button: 'AI가 메모 읽기',
  buttonHint:
    '저장한 메모에서 이름과 전화번호를 제거한 사본만 AI에 전송합니다. 기업 정보와 일정은 자동으로 변경되지 않습니다.',
  reading: 'AI가 메모를 읽는 중입니다…',
  failed: '메모를 읽지 못했습니다.',
  notFound: '방금 저장한 기록을 찾지 못했습니다. 화면을 새로고침해 주세요.',
  title: 'AI가 메모에서 읽은 것 · 확인 전',
  noProposals: '바꿀 것은 읽지 못했습니다.',
  /** "이름 1개 · 연락처 1개를 지우고 보냈습니다." 지운 것이 없으면 보이지 않는다. */
  removed: (names: number, contacts: number) =>
    `${[names > 0 ? `이름 ${names}개` : '', contacts > 0 ? `연락처 ${contacts}개` : '']
      .filter((part) => part)
      .join(' · ')}를 지우고 보냈습니다.`,
  kindLabel: { PROCESS: '공정', INDUSTRY: '산업', NEXT_SCHEDULE: '다음 일정' } as const,
  /** "아연도금 → 니켈도금". 지금 값이 없으면 새 값만. */
  change: (before: string, after: string) => (before ? `${before} → ${after}` : after),
  /** "(메모: '니켈도금으로 바꾸고 싶다고 함')" */
  quote: (text: string) => `(메모: '${text}')`,
  apply: '반영',
  applied: '반영됨 ✓',
  applyFailed: '반영하지 못했습니다.',
  /** 꼬리 질문 파일에 공정 확인 질문이 없어 기존 저장 창구로 반영할 수 없을 때. */
  cannotApply: '이 화면에서 반영할 수 없습니다.',
  /**
   * (#997, PM 결정 2026-11-29) 메모에서 AI가 뽑은 사실 줄 묶음. 값을 바꾸는 제안과 따로 그린다.
   * [올리기]를 눌러야 저장되고(기업 정보의 "담당자가 확인한 것"에 보인다), [안 올림]은 저장 없이 그 줄만 닫는다.
   */
  factsTitle: '추출 정보',
  factsHint: '반영한 항목은 기업 개요와 선정 근거에 표시됩니다.',
  factShow: '반영',
  factHide: '건너뛰기',
  factEdit: '고쳐 쓰기',
  factEditDone: '고쳐 쓰기 닫기',
  /** 읽어 주는 도구용 이름: "12월에 2호기 증설 예정 올리기" */
  factShowLabel: (text: string) => `${text} 반영`,
  factHideLabel: (text: string) => `${text} 안 올림`,
  factEditLabel: (text: string) => `${text} 고쳐 쓰기`,
  factInputLabel: '올릴 글',
  factShown: '올렸습니다 · 기업 정보에 보임',
  factFailed: '올리지 못했습니다.',
  factEmpty: '올릴 글을 적어 주세요.',
  /** 전화번호 · 이메일이 든 글은 서버가 받지 않는다. 누르기 전에 먼저 알린다. */
  factContact: '전화번호나 이메일이 들어 있어 올릴 수 없습니다. 지우고 올려 주세요.',
  /** AI에 보낼 때 이름 · 연락처를 지운 자리 표시가 글에 남아 있을 때의 안내(막지는 않는다). */
  factPlaceholder:
    '지운 자리 표시([이름] 등)가 남아 있습니다. [고쳐 쓰기]로 다듬어 올릴 수 있습니다.',
} as const;

/**
 * 알아낸 것을 담당자 확인 뒤 기업 정보에 올리기(#997, PM 결정 2026-11-29 시안 "통화로 알아낸 것을 담당자 확인 뒤 기업 정보에 올리기").
 * 통화 · 메일 · 대면에서 고른 답과, 메모에서 AI가 뽑은 사실을 담당자가 "올리기"로 확인한 것만
 * 한눈에와 왜 이 회사인가에 근거로 보인다. 공식 자료 근거(등급)와 담당자 근거("담당자 확인")는 따로 표시한다.
 */
export const learnedFactTexts = {
  show: '반영',
  hide: '건너뛰기',
  showAll: '모두 반영',
  later: '나중에',
  fix: '수정',
  lower: '내리기',
  fixSave: '수정 후 반영',
  cancel: '취소',
  restore: '되돌리기',
  reload: '다시 읽기',
  /** 읽어 주는 도구용 단추 이름: "지금 도금 방식 외주 줌 올리기" */
  actionLabel: (line: string, action: string) => `${line} ${action}`,
  /** 줄 이름과 값 사이: "지금 도금 방식 외주 줌" */
  line: (name: string, value: string) => `${name} ${value}`,
  /** 출처 한 줄: "11/7 통화 · 영업 담당". 종류나 사람을 모르면 그 조각을 뺀다. */
  source: (parts: readonly (string | null)[]) =>
    parts.filter((part): part is string => Boolean(part)).join(' · '),
  /** "11/7 통화" */
  heardOn: (date: string, kind: string | null) => (kind ? `${date} ${kind}` : date),
  /** 메모에서 온 글의 출처: 메모 / 접촉(통화 · 메일 · 대면) 기록의 한 줄 메모. */
  memoKind: { NOTE: '메모', OUTCOME: '접촉 메모' } as const,

  // ── 가. 접촉을 저장한 뒤(기록 남기기 칸)
  askTitle: (count: number) => `이번 접촉 확인 사항 ${count}건`,
  askLead: '기업 정보에 반영하시겠습니까?',
  askHint:
    '반영한 항목은 기업 정보의 근거가 됩니다. 미확인 항목은 [건너뛰기]를 선택해 주세요. 기업 상세에서 수정할 수 있습니다.',

  // ── 나. 기업 상세 › 한눈에
  glanceLabel: '통화 확인 사항',
  /** 줄 끝 링크(뒤에 ↓): 누르면 오른쪽 "기록" 칸의 그 줄로 간다. */
  recordLink: '기록',
  memoLink: '메모',
  /** 줄 뒤 흐린 덧말: "담당자 확인 · 11/7 통화" / "담당자가 고침 · 11/7 통화" */
  confirmed: '담당자 확인',
  corrected: '담당자 수정',
  pendingLead: '통화 확인 사항 가운데',
  pendingCount: (count: number) => `아직 정하지 않은 것 ${count}가지`,
  pendingTail: '가 있습니다',
  /** 알림 줄의 첫 줄 내용: "자료·견적 요청: 견적 요청 (11/25 메일)" */
  pendingLine: (name: string, value: string, heardOn: string) => `${name}: ${value} (${heardOn})`,
  /** 여러 가지일 때 첫 줄 뒤: "외 1가지" */
  pendingMore: (rest: number) => `외 ${rest}가지`,
  pendingOpen: '모두 보기',
  pendingClose: '접기',
  pendingListLabel: '아직 정하지 않은 것',

  // ── 다. 기업 상세 › 왜 이 회사인가 › 담당자가 확인한 것
  groupTitle: '담당자가 확인한 것',
  groupHint: '통화 · 메일 · 대면에서 들은 것 · 출처는 그 기록',
  recordView: '기록 보기',
  memoView: '메모 보기',
  /** 메모에서 온 줄의 이름 칸. */
  memoName: '메모에서',
  /** 고친 줄 아래 작은 글: 통화에서는 "외주 줌" (11/7 통화) */
  heardWas: (answer: string, heardOn: string) => `통화에서는 "${answer}" (${heardOn})`,
  /** 고친 줄의 출처: "담당자가 고침 · 11/29 · 영업 담당" */
  correctedBy: (date: string | null, name: string | null) =>
    ['담당자 수정', date, name].filter((part): part is string => Boolean(part)).join(' · '),
  /** 결정 전인 것이 있을 때 묶음 안 한 줄. 정하는 곳은 위 "한눈에"의 주황 줄 하나다. */
  pendingInGroup: (count: number) =>
    `아직 정하지 않은 것 ${count}가지는 위 "기업 개요"의 주황 줄에서 정합니다.`,
  hiddenToggle: (count: number) => `올리지 않은 것 ${count}가지`,
  hiddenListLabel: '올리지 않은 것',
  /** 메모에서 온 글을 내린 직후 그 자리에. */
  lowered: '내렸습니다',

  // ── 마. [고치기]
  fixing: '수정 중',
  fixAsk: '무엇으로 고칠까요?',
  fixNote: '기업 정보에 보이는 내용만 바뀝니다. 통화 기록의 답과 영업 단계 · 점수는 그대로입니다.',
  /** 들은 답과 같은 보기를 다시 고르면 고침을 되돌린다. */
  fixBackToHeard: '통화에서 들은 답으로 되돌립니다.',
  /** 꼬리 질문 묶음을 못 읽었거나 그 질문이 묶음에 없어 보기를 보일 수 없을 때. */
  fixNoQuestions: '질문 목록을 불러오지 못해 답변을 수정할 수 없습니다. 화면을 새로고침해 주세요.',
  memoFixLabel: '기업 정보에 보일 글',
  memoFixEmpty: '글을 적어 주세요.',
  memoFixContact: '전화번호나 이메일이 들어 있어 올릴 수 없습니다. 지우고 올려 주세요.',

  // ── 저장 · 오류
  saveFailed: '저장하지 못했습니다.',
  stale: '그 사이 답이 바뀌었습니다.',
  staleHint: '[다시 읽기]를 선택해 최신 추출 정보를 확인해 주세요.',
  pickStaffFirst: '먼저 담당자를 선택해 주세요.',

  // ── 기록으로 가기(활동 이력)
  recordMissing: '그 기록을 찾지 못했습니다. 오래된 기록이면 활동 이력에 보이지 않을 수 있습니다.',
} as const;

/**
 * 영업 코치(#742, PM 결정 2026-11-14): 기록 칸 위 "확인사항", 메모 [보내기] → 정리·빠진 필수 질문·피드백 확인,
 * [이대로 저장]·[고치기]. 이름은 이 PC 안에만 남고 AI에는 직함과 내용만 간다. 사람이 저장을 눌러야 저장된다.
 */
export const coachTexts = {
  checklistLabel: '확인사항',
  /** "확인사항: 통화 상대 · 다음 할 일" */
  checklist: (keywords: readonly string[]) => `확인사항: ${keywords.join(' · ')}`,
  memoLabel: '통화 메모',
  memoPlaceholder:
    '예: 생산관리팀 김 과장 통화. 아연도금 외주 처리. 회사소개서 발송 예정, 금요일 재연락',
  send: 'AI 분석 요청',
  /** #847: 메모 칸 아래 안내를 한 줄로(전에는 두 문장 + 이름 안내 두 문장). AI로 나간다는 사실은 남긴다. */
  sendHint:
    '연락처와 이름을 제거한 영업 기록을 외부 AI로 보냅니다. 분석 비용이 발생할 수 있습니다.',
  /** #847: 영업 코치 칸의 메모(접촉 아님) 안내 한 줄. 고칠 수 없다는 것과 이름이 AI로 안 간다는 것만. */
  noteHint: '메모는 수정하거나 삭제할 수 없습니다. 이름은 AI에 전송하지 않습니다.',
  direct: '직접 입력',
  sending: 'AI가 메모를 정리하는 중입니다…',
  failed: '코치 답을 받지 못했습니다.',
  title: 'AI 정리안 · 검토 필요',
  summary: (text: string) => `요약: ${text}`,
  filledTitle: 'AI 답변 초안',
  filledMark: 'AI 초안',
  noFilled: '메모에서 확인한 답변이 없습니다.',
  suggestTitle: 'AI 제안 · 선택한 제안만 반영됩니다.',
  suggestMark: 'AI 제안',
  suggestPick: '제안 선택',
  suggestPicked: '선택됨 ✓',
  suggestUndo: '선택 해제',
  missingTitle: '미응답 필수 질문',
  missingNone: '미응답 필수 질문이 없습니다.',
  /** (#748) "단계: 연결 전 → 연결됨 (저장하면)" */
  stepMove: (before: string, after: string) => `단계: ${before} → ${after} (저장하면)`,
  stepSame: (step: string) => `단계: ${step} 그대로`,
  feedbackTitle: '코치 피드백',
  feedbackNone: '이번에는 짚을 것이 없습니다.',
  nextCallTitle: '다음 통화 확인 사항',
  nextCallNone: '다음 통화에 따로 물어볼 것이 없습니다.',
  /** (#915) 비슷한 성사 회사의 기록을 근거로 한 제안. 보여 주기만 하고 저장하지 않는다. */
  similarTitle: '유사 성사 사례',
  similarNone: '이번에는 사례에서 따로 제안할 것이 없습니다.',
  /** "함께 본 성사 회사: B금속(아연도금), C산업(자동차 부품)" */
  similarBasis: (items: string[]) => `함께 본 성사 회사: ${items.join(', ')}`,
  similarOpen: (name: string) => `${name} 상세 새 창으로 열기`,
  /** (#916) "찾아본 것: A정밀 기준, 공정·산업이 겹치는 거절 회사 1곳 · 지난 영업 분석 2건(최근 것부터)" */
  lookups: (labels: string[]) => `참고 자료 ${labels.join(' · ')}`,
  /** "(메모: '견적 요청함')" */
  quote: (text: string) => `(메모: '${text}')`,
  /** "다음 일정: 11/21 다시 연락" */
  schedule: (date: string, label: string) => `다음 일정: ${date} ${label}`,
  scheduleNoDate: (label: string) => `다음 할 일: ${label} (날짜는 메모에 없음)`,
  save: '이대로 저장',
  edit: '수정',
  /** #847: 피드백·물어볼 것이 어디에 남는지 저장 단추 위 한 줄로(전에는 칸마다 한 줄씩, [고치기] 안내까지 세 줄). */
  savedWhere: '저장하면 피드백은 회사 보고서에, 물어볼 것은 다음 확인사항에 남습니다.',
  /**
   * [기록 남기기 › 확인 화면 [고치기]로 연 양식 › "언제 할까요?" 날짜 칸 아래 작은 한 줄] (#1011, #1004 후속)
   * 확인 화면의 일정 내용(영업 코치가 메모에서 읽은 문장이거나 담당자가 고쳐 쓴 글)을 그대로 이어 쓴다는 안내.
   * 다음 할 일을 다른 보기로 바꾸면 이 줄은 사라지고 할 일 이름이 일정 내용이 된다.
   * "일정 내용: 샘플 결과 설명하러 방문 (확인 화면에서 정한 내용)"
   */
  keptNote: (note: string) => `일정 내용: ${note} (확인 화면에서 정한 내용)`,
  adviceFailed: '접촉은 저장했지만 피드백을 남기지 못했습니다.',
  prepFailed: '접촉은 저장했지만 다음 통화 준비를 남기지 못했습니다.',
} as const;

/** '로'/'으로': 끝 글자에 받침이 없거나 ㄹ받침이면 '로', 그 밖의 받침이면 '으로'. 한글이 아니면 '(으)로'. */
function directionMark(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (Number.isNaN(code) || code < 0 || code >= 11172) return '(으)로';
  const final = code % 28;
  return final === 0 || final === 8 ? '로' : '으로';
}

/**
 * #985(PM 결정 2026-11-29, 시안 "기록 남기기 — 만들 흐름") 기업 상세 › 영업 코치 › 기록 남기기 단순화.
 * 고르는 것은 종류 하나 + 메모. 발신/수신 · 결과 · 날짜는 확인 화면에서 한 줄로 보고 바꾼다.
 * 영업 코치를 못 쓰면(스위치 꺼짐 · 한도) 전의 직접 고르는 양식이 그대로 나온다.
 */
export const quickRecordTexts = {
  /** 이 칸의 종류 단추 글. 다른 화면이 같이 쓰는 contactMethodLabels("전화")는 바꾸지 않는다. */
  kindLabels: { CALL: '통화', EMAIL: '메일', VISIT: '대면', MEMO: '메모' } as const,
  memoLabel: '메모',
  memoPlaceholders: {
    CALL: '통화 내용을 적어 주세요',
    EMAIL: '메일 내용을 적어 주세요',
    VISIT: '만나서 나눈 이야기를 적어 주세요',
    MEMO: '메모를 적어 주세요',
  } as const,
  examplesTitle: '이렇게 적어 보세요',
  /** 누르는 단추가 아니라 보기 글이다. 종류를 바꾸면 예시도 바뀐다. */
  examples: {
    CALL: [
      '발신 · 구매팀과 통화, 견적 요청 받음',
      '수신 · 샘플 문의 전화 옴',
      '부재',
      '금요일 오전에 다시 전화하기로',
      '반응 좋음 · 인증서에 관심',
      '납기가 길다고 걱정함',
    ],
    EMAIL: [
      '보냄 · 회사 소개서 첨부',
      '받음 · 견적 조건 회신',
      '미회신',
      '반응 좋음 · 샘플을 보내 달라고 함',
    ],
    VISIT: [
      '방문 · 샘플 전달, 두께 요구 확인',
      '내방 · 공장 견학 옴',
      '면담 불발',
      '다음 주 수요일 다시 방문',
    ],
    MEMO: ['연말까지 발주 계획 없음', '담당 부서가 바뀜'],
  } as const,
  /** 메모가 "부재" 낱말뿐일 때 [보내기 유료] 대신 보이는 단추(AI 없음). */
  absentSave: '저장',
  absentHint: '이 메모는 AI 없이 바로 저장합니다(비용 없음).',
  absentSavedTitle: '부재로 저장했습니다 · AI 비용 없음',
  /** 저장한 부재 접촉 한 줄의 결과 말. "통화 · 발신 · 연결 안 됨 · 11/29" */
  absentResult: { CALL: '미연결', EMAIL: '미회신', VISIT: '면담 불발' } as const,
  absentAskSchedule: {
    CALL: '후속 통화 일정을 등록하시겠습니까?',
    EMAIL: '후속 이메일 발송 일정을 등록하시겠습니까?',
    VISIT: '후속 방문 일정을 등록하시겠습니까?',
  } as const,
  absentClose: '안 잡고 닫기',
  /** 메모에 전화번호 · 이메일이 있으면 누르기 전에 먼저 알린다(AI 비용이 먼저 나가지 않게). */
  contactAlertTitle: '전화번호와 이메일을 제외하여 입력해 주세요.',
  contactAlertBody:
    '기록 메모에는 연락처를 저장하지 않습니다. 연락처는 "담당자 연락처" 칸의 상대 담당자 줄에 적어 주세요.',
  /** 종류 [메모]: 메모로만 저장은 되지만 영업 코치에게 보낼 수는 없을 때. */
  memoContactBlocked:
    '전화번호 · 이메일이 있는 메모는 영업 코치에게 보낼 수 없습니다. 메모로만 저장은 됩니다.',
  /** 영업 코치를 못 쓸 때 서버 안내 뒤에 붙이는 말. "오늘 영업 코치 한도를 넘었습니다. 직접 골라 저장할 수 있습니다." */
  fallbackHint: '직접 선택해 저장할 수 있습니다.',
  // ---- 확인 화면([보내기] 뒤) ----
  /** "AI가 정리한 것 · 확인 전 · 대면 기록으로 저장" */
  titleAs: (kind: string) => ` · ${kind} 기록으로 저장`,
  factSummary: '요약',
  factDirection: '방향',
  factDate: '날짜',
  factReaction: '반응',
  factNext: '다음',
  /** 기본 방향(우리가 먼저)일 때 값 뒤에 붙는 작은 글. */
  directionOurs: '(우리가 먼저)',
  /** "수신으로 바꾸기" · "내방으로 바꾸기" */
  directionSwitch: (label: string) => `${label}${directionMark(label)} 바꾸기`,
  today: '(오늘)',
  change: '바꾸기',
  changeClose: '접기',
  fromMemo: '(메모에서 읽음)',
  skipped: '건너뜀',
  dateLabel: '접촉 날짜',
  dateFuture: '접촉 날짜는 오늘까지입니다.',
  dateEmpty: '접촉 날짜를 입력해 주세요.',
  nextNoDate: '일정 미정',
  nextSetDate: '날짜 지정',
  nextActionLabel: '후속 조치',
  nextDateLabel: '다음 일정 날짜',
  // (#1004, PM 결정 2026-11-29) 다음 일정의 내용: 영업 코치가 메모에서 뽑은 짧은 문장을 제안하고 고쳐 쓸 수 있다.
  nextNoteLabel: '내용',
  /** 내용 칸을 비워 두면 고른 할 일 이름이 일정 내용이 된다. '비워 두면 "다시 연락"으로 저장됩니다.' */
  nextNoteHint: (label: string) => `비워 두면 "${label}"${directionMark(label)} 저장됩니다.`,
  /**
   * 일정 내용에 "[이름]"처럼 지운 자리 표시가 남아 있을 때 "다음" 줄 아래 작은 안내.
   * button = 그 줄의 단추 글("바꾸기" · "날짜 잡기"). 칸이 이미 열려 있으면 null.
   */
  nextNotePlaceholder: (button: string | null) =>
    button
      ? `지운 자리 표시가 남아 있습니다. [${button}]로 다듬을 수 있습니다.`
      : '지운 자리 표시가 남아 있습니다. 내용 칸에서 다듬을 수 있습니다.',
  nextNoteOver: (max: number, used: number) =>
    `일정 내용은 ${max}자까지입니다(지금 ${used}자). 줄인 뒤 저장해 주세요.`,
  /** 일정 내용에 전화번호 · 이메일이 있을 때(제목은 contactAlertTitle을 같이 쓴다). */
  nextNoteContactBody:
    '일정 내용에는 연락처를 저장하지 않습니다. 연락처는 영업 단계 카드의 "상대 담당자 연락처"에 적어 주세요.',
  missingTitle: '미응답 항목 · 답변을 입력하거나 건너뛰세요.',
  skip: '이 질문 건너뛰기',
  skipMark: '×',
  undoSkip: '되돌리기',
  mustTag: '꼭 확인',
  /** "AI 제안: 기존 거래처 유지" — 미리 고르지 않는다. */
  suggestHint: (label: string) => `AI 제안: ${label}`,
  otherLabel: '기타: 어떤 부분인가요',
  otherHint:
    '기타를 선택하면 세부 내용을 입력할 수 있습니다. 입력한 내용은 접촉 메모에 함께 저장됩니다.',
  /** 메모 끝에 덧붙이는 글. " / 좋게 본 부분: 시험 성적서를 바로 보내 준 점" */
  otherMemo: (keyword: string, text: string) => ` / ${keyword}: ${text}`,
  /** 기타 글까지 더한 메모가 상한을 넘을 때. 기타 글에 쓸 수 있는 글자 수와 넘친 글자 수를 함께 알린다. */
  memoOver: (max: number, left: number, over: number) =>
    `메모에 기타 글을 더하면 ${max}자를 넘습니다. 기타 글은 ${left}자까지 쓸 수 있습니다(지금 ${over}자 초과). 줄인 뒤 저장해 주세요.`,
  /** 끝난 결과 제안 상자. "제안: 이 회사를 거절로 끝낼까요?" */
  closeAsk: (label: string) => `제안: 이 회사를 ${label}${directionMark(label)} 끝낼까요?`,
  closeLabels: { WON: '성사', LOST: '거절', ON_HOLD: '보류' } as Record<string, string>,
  closeDecline: '아니요, 계속 진행',
  closeSkipNotice: '이유를 ×로 건너뛰면 거절로 넘기지 않고 통화 기록만 저장합니다.',
  saveHint: '[저장]을 누르면 기록이 반영됩니다. 미응답 질문은 다음 통화의 확인 사항에 표시됩니다.',
  // ---- 종류 [메모] ----
  noteOnly: '메모로만 저장',
  noteToCoach: '영업 코치에게 보내기',
  noteGuide:
    '상대와 나눈 이야기(대면 · 통화 · 클레임 등)는 [영업 코치에게 보내기]로 남기면 상대 반응과 일정이 함께 정리됩니다.',
  noteToBlocked: '받는 사람이 있는 메모는 전달 사항으로 저장됩니다',
  /** 접촉 메모 상한(메모 칸 상한보다 짧다)을 넘는 메모는 영업 코치에게 보낼 수 없다. */
  noteTooLong: (max: number, used: number) =>
    `영업 코치에게 보내는 메모는 ${max}자까지입니다(지금 ${used}자). 줄이거나 메모로만 저장해 주세요.`,
  kindAsk: '접촉 유형을 선택해 주세요.',
  kindAskHint: '유형은 한 가지를 선택할 수 있습니다.',
  noteSaved: '메모를 저장했습니다',
  noteSchedule: '일정 등록',
  close: '닫기',
} as const;

/** #771 전달 사항(PM 결정 2026-11-15·16): 다른 직원이 회사 건으로 남기는 말, 받는 사람이 확인한다. */
export const handoffTexts = {
  title: '전달 사항',
  /** #998 프로그램이 남긴 전달 사항(공장주소가 같은 후보 쌍)의 보낸 쪽 이름. */
  programSender: '시스템',
  open: '전달 사항 남기기',
  textLabel: '전달 내용',
  textPlaceholder: '예: 기술팀 확인 — 도금 두께 요구는 우리 설비로 가능',
  toLabel: '받는 사람',
  send: '전달하기',
  cancel: '닫기',
  confirm: '확인 완료',
  confirmed: '확인함',
  /** "검수 담당 → 영업 담당 · 11/16" */
  line: (from: string, to: string, day: string) => `${from} → ${to} · ${day}`,
  waiting: (n: number) => `확인 전 ${n}건`,
  /** #794: 받는 사람이 아닌 사람에게 보이는 상태. "박 이사 확인 전" */
  waitingFor: (to: string) => `${to} 확인 전`,
  saveFailed: '전달 사항을 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.',
  needStaff: '전달 사항을 등록하려면 담당자를 선택해 주세요.',
} as const;

/** #799 운영 관리 화면(운영 담당만). 보기 전용: 자료 갱신은 운영 명령으로 하고 여기서는 안내만. */
export const operationsTexts = {
  loadError: '운영 관리 화면을 불러오지 못했습니다.',
  forbidden: '운영 관리 화면은 운영 담당만 볼 수 있습니다.',
  usageTitle: (month: string) => `AI 사용액 · ${month}`,
  usageTotal: (used: string, limit: string, percent: number) =>
    `${used} / 한도 ${limit} (${percent}%)`,
  usageCalls: (calls: number, limit: number) => `호출 ${calls} / ${limit}회`,
  usageAlertLine: (percent: number) =>
    `사용량이 한도의 ${percent}% 이상이면 영업 홈에 알림이 표시됩니다.`,
  groupNames: {
    RESEARCH: '회사 조사·후보 판단',
    WEB_SEARCH: '웹 검색(홈페이지 찾기)',
    SALES: '영업 기록·영업 코치',
    OTHER: '그 밖',
  },
  groupLine: (calls: number) => `${calls}회`,
  dailyTitle: '날짜별',
  autoResearchToday: (used: string, limit: string | null) =>
    limit
      ? `오늘 자동 조사 ${used} / 하루 ${limit}`
      : `오늘 자동 조사 ${used} · 자동 조사 비활성화`,
  sourcesTitle: '자료 현황',
  sourceNames: {
    FACTORY_FILE: '산단공 등록공장현황 파일',
    FACTORY_REGISTRY: '공장등록 조회(산단공)',
    FACTORY_PROFILE: '팩토리온 공장조회',
    WATER_LIST: '수질유해물질 업체 명단',
    AI_JUDGMENT: 'AI 후보 판단',
  },
  sourceHead: ['자료', '기준일', '등록일', '행 수', '다음 갱신 권장'],
  overdue: '갱신 권장일 경과',
  none: '—',
  refreshHowTo: '자료를 갱신하려면 운영 안내서의 ‘자료 갱신’ 절을 확인해 주세요.',
  blockedTitle: '최근 전송 차단 10건',
  blockedEmpty: '전송 차단 기록이 없습니다.',
  /** #980(PM 결정 2026-11-28): 가린 상대 담당자 연락처·메모를 누가 언제 열었는지. 연 값은 보이지 않는다. */
  revealsTitle: '연락처 열람 기록 (최근 50건)',
  revealsEmpty: '연락처 열람 기록이 없습니다.',
  revealKinds: { CONTACT: '상대 담당자 연락처', NOTE: '메모에 포함된 연락처' },
} as const;

/** #972 운영 관리 새 톤에서 더한 글자. 값은 모두 운영 응답에 있는 것만 쓴다. */
export const operationsToneTexts = {
  /** 큰 금액 옆 작은 글. 예: "/ 한도 $20.00 (83%)" (금액과 이으면 전과 같은 "$16.50 / 한도 $20.00 (83%)") */
  usageLimit: (limit: string, percent: number) => `/ 한도 ${limit} (${percent}%)`,
  /** 사용 비율이 알림 비율 이상일 때 막대 아래 주의 글. 예: "알림 기준 80% 이상입니다" */
  usageOver: (percent: number) => `알림 기준 ${percent}% 이상입니다`,
  /** 날짜별 제목 옆. 서버는 이번 달에 쓴 날만 준다. 예: "이번 달 쓴 날 8일" */
  dailyNote: (days: number) => `이번 달 AI 사용일 ${days}일`,
  /** 막힌 전송 제목 옆. 예: "2건" */
  blockedCount: (count: number) => `${count}건`,
} as const;

/** #810: https 인증서 오류로 같은 주소의 http로 읽은 근거. 출처 주소가 http면 그 옆에 붙인다. */
export const sourceUrlTexts = {
  insecure: ' (암호화 없는 주소로 읽음)',
} as const;

/**
 * #798(PM 지시 2026-11-16): 신규 거래처 찾기 다시 짜기 — 새 후보 찾기 접기, 지역 권역, 조건 더 보기, 자료 기준,
 * 카드 의견 고르기 칸.
 */
export const listSimple = {
  ingestPanelTitle: '새 후보 발굴',
  ingestPanelButton: '새 후보 발굴',
  ingestCostHint: 'AI 탐색 시 비용이 발생할 수 있습니다.',
  ingestHistory: '최근 발굴 결과',
  ingestRequired: '필수',
  ingestIndustryRefine: '산업으로 좁히기',
  ingestIndustryAll: '전체 산업',
  ingestIndustrySelected: (count: number) => `${count}개 선택`,
  ingestRegionDefault: (regions: string[]) => `기본 지역 · ${regions.join(' · ')}`,
  /** 목록 머리 [조건 더 보기]. n은 지금 걸려 있는 더 보기 안 조건 수(0이면 숫자 없음). */
  moreConditions: (active: number) => (active > 0 ? `조건 더 보기 (${active})` : '조건 더 보기'),
  /** 지역 선택란 묶음 제목. */
  regionPresetGroup: '권역',
  regionCityGroup: '시·군 직접 선택',
  /** 새 후보 찾기 지역 칸. */
  regionGroupLabel: '지역(권역)',
  regionGroupHint: '여러 권역을 함께 고를 수 있습니다',
  regionDirect: '시·군 직접 선택',
  /** #961 시·군 직접 고르기에서 권역에 안 든 시·도 통째 선택지 줄 제목. */
  regionWholeSection: '시·도 전체',
  /** "천안·아산 (천안시·아산시)" */
  regionGroupOption: (label: string, regions: readonly string[]) =>
    `${label} (${regions.join('·')})`,
  /** 자료 기준 줄 제목과 종류 이름. */
  dataBasisTitle: '자료 기준',
  dataBasisKinds: {
    FACTORY_FILE: '산단공 공장현황 파일',
    FACTORY_LOOKUP: '공장조회(팩토리온)',
    WATER_LIST: '수질 유해물질 업체 명단',
    AI_JUDGMENT: '마지막 AI 판단',
  } as Record<string, string>,
  /** "산단공 공장현황 파일 2025-12-31" */
  dataBasisItem: (name: string, asOf: string) => `${name} ${asOf}`,
  dataBasisNone: '등록된 공공자료가 없습니다.',
  /** 카드 의견 고르기 칸. */
  opinionSelectLabel: '의견',
  opinionSelectPlaceholder: '검토 의견 선택',
} as const;

/** #824 영업 분석 맨 위 "AI 분석 피드백" 카드. AI가 쓴 글이라 늘 "확인 필요"를 붙인다. */
export const analysisFeedbackTexts = {
  title: 'AI 분석 피드백',
  aiTag: 'AI 생성 · 담당자 검토 필요',
  intro: '집계와 연락처 등을 가린 영업 기록을 바탕으로 성과와 정체 이유, 다음 조치를 정리합니다.',
  request: 'AI 분석 요청',
  /** (#974) 영업 분석 머리 오른쪽 바로가기. 누르면 아래 이 카드로 내려가기만 하고 분석은 시작하지 않는다. */
  jump: 'AI 분석 피드백으로 이동',
  jumpHint: '피드백 카드로 이동합니다. 분석은 카드에서 요청할 수 있습니다.',
  refresh: '재분석 요청',
  stale: '분석 이후 기록 변경',
  loading: 'AI 분석을 진행 중입니다… 기록이 많으면 2분까지 걸릴 수 있습니다.',
  switchOff: '영업 기록의 AI 전송 설정이 비활성화되어 있습니다.',
  needStaff: '분석을 요청하려면 담당자를 선택해 주세요.',
  empty: '저장된 AI 분석 결과가 없습니다.',
  failureTitle: '거절 및 진행 정체 요인',
  successTitle: '영업 성과 요인',
  nextTitle: '후속 영업 제안',
  supportTitle: '분석 근거 및 판단 보류',
  evidenceTitle: '분석 근거',
  heldBackTitle: '판단 보류',
  /** #887 지난 분석 제안을 돌아본 묶음. */
  lookBackTitle: '이전 제안 검토',
  lookBackFrom: (day: string) => `${day} 분석의 제안을 이후 영업 기록과 비교했습니다.`,
  /** #887 다음 할 일을 일정으로. [넣기]를 눌러야 저장된다. */
  suggestionsTitle: '후속 일정 제안',
  suggestionsNote: '[일정 등록]을 누르면 해당 기업의 다음 일정으로 저장됩니다.',
  parts: {
    where: '발생 단계',
    why: '주요 원인',
    signals: '사전 징후',
    vsSuccess: '성사 사례와의 차이',
    next: '후속 조치',
  } as Record<string, string>,
  successParts: { where: '도달 단계', why: '핵심 요인', signals: '공통 징후' } as Record<
    string,
    string
  >,
  evidence: (items: readonly string[]) => items.join(' · '),
  compareTitle: (from: string, to: string) => `이전 기간 대비 (${from} ~ ${to})`,
  compareKeys: {
    CONTACTED: '접촉',
    WON: '성사',
    LOST: '거절',
    ON_HOLD: '보류',
    IN_PROGRESS: '진행 중',
  } as Record<string, string>,
  generated: (day: string, cost: string | null) =>
    cost ? `분석일 ${day} · 분석 비용 ${cost}` : `분석일 ${day}`,
  failed: 'AI 분석 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.',
  /** #1057 아래 카드(거절 · 성과 요인)의 읽기 프로그램용 이름. */
  readingLabel: 'AI 분석 피드백 — 거절 및 성과 요인',
} as const;

/** #918 영업 분석 탭과 "지난 분석"(받을 때마다 저장된 AI 분석을 다시 보기, AI 호출 없음). */
export const pastAnalysisTexts = {
  tabNow: '분석',
  tabPast: '지난 분석',
  tabsLabel: '영업 분석 보기',
  intro: 'AI 분석 결과는 요청할 때마다 저장됩니다. 저장된 결과는 추가 AI 호출 없이 열 수 있습니다.',
  empty: '저장된 분석이 없습니다. [분석] 탭에서 AI 분석을 요청할 수 있습니다.',
  loadError: '지난 분석을 불러오지 못했습니다.',
  openError: '이 분석을 열지 못했습니다.',
  allPeriod: '전체 기간',
  /** "11/01 ~ 11/20" */
  period: (from: string | null, to: string | null) => `${from ?? '처음'} ~ ${to ?? '오늘'}`,
  /** "11/25 14:02 받음 · 기간 11/01 ~ 11/20 · 영업 담당 · 다음 할 일 3개" */
  line: (when: string, period: string, by: string, nextCount: number) =>
    `${when} 받음 · 기간 ${period} · ${by} · 다음 할 일 ${nextCount}개`,
  noHeadline: '(다음 할 일 없음)',
  loading: '여는 중…',
} as const;

/**
 * 그림 아래 요약 문장과 말풍선(#898, PM 요청 2026-11-22 "분석 그래프나 도식화 아래에 분석 요약 내용").
 * 그림과 같은 값으로 화면이 만드는 문장이다(AI 없음). 표본이 기준보다 적으면 비율을 말하지 않는다.
 */
export const chartSummaryTexts = {
  funnelReached: (contacted: number, stage: string, count: number) =>
    `접촉한 ${contacted}곳 가운데 ${count}곳이 ${stage}까지 갔습니다.`,
  funnelNoneReached: (contacted: number) => `접촉한 ${contacted}곳 모두 아직 연결 전입니다.`,
  funnelWon: (count: number) => `성사는 ${count}곳입니다.`,
  funnelNoWon: '아직 성사는 없습니다.',
  funnelMostStopped: (stage: string, count: number) =>
    `가장 많이 멈춘 단계는 ${stage}(${count}곳)입니다.`,
  funnelPassRate: (percent: number) => `이 단계에서 다음으로 넘어간 비율은 ${percent}%입니다.`,
  smallSample: (min: number) => `표본이 ${min}곳보다 적어 비율은 아직 보지 않습니다.`,
  funnelCalloutLabel: (stage: string) => `${stage}에서 멈춤`,
  lostTop: (total: number, reason: string, count: number) =>
    `거절 ${total}곳 가운데 가장 많은 이유는 ${reason}(${count}곳)입니다.`,
  gridMost: (process: string, industry: string, count: number) =>
    `가장 많이 접촉한 조합은 ${process} × ${industry}(${count}곳)입니다.`,
  gridTie: (count: number, ties: number, process: string, industry: string) =>
    `${count}곳씩 접촉한 조합이 ${ties}개로 가장 많습니다(예: ${process} × ${industry}).`,
  gridTieCalloutLabel: (ties: number) => `조합 ${ties}개가 같음`,
  gridWon: (process: string, industry: string, count: number) =>
    `성사가 가장 많이 나온 조합은 ${process} × ${industry}(${count}곳)입니다.`,
  gridNoWon: '아직 성사가 나온 조합은 없습니다.',
  /** 서버가 산업군 없는 회사를 모으는 칸 이름(geosan/dashboard/sales_analysis.py NO_INDUSTRY_NAME). */
  unconfirmedIndustry: '산업 확인 전',
  gridAllSmall: (min: number) =>
    `모든 조합이 표본 ${min}곳 미만이라 성사율은 아직 견주지 않습니다.`,
  gridCalloutLabel: (process: string, industry: string) => `${process} × ${industry}`,
  timelineStatus: (total: number, open: number, won: number, lost: number, hold: number) =>
    `회사 ${total}곳 가운데 진행 중 ${open}곳 · 성사 ${won}곳 · 거절 ${lost}곳 · 보류 ${hold}곳입니다.`,
  timelineOpenStep: (step: string, count: number) =>
    `진행 중인 회사는 ${step} 단계에 가장 많이 머물러 있습니다(${count}곳).`,
  timelineCalloutLabel: '진행 중',
  monthChange: (month: string, count: number, diff: number) =>
    diff > 0
      ? `${month} 접촉은 ${count}곳으로 지난달보다 ${diff}곳 늘었습니다.`
      : diff < 0
        ? `${month} 접촉은 ${count}곳으로 지난달보다 ${-diff}곳 줄었습니다.`
        : `${month} 접촉은 ${count}곳으로 지난달과 같습니다.`,
  monthPeak: (month: string, count: number) =>
    `최근 12개월 가운데 접촉이 가장 많았던 달은 ${month}(${count}곳)입니다.`,
  monthTotals: (won: number, lost: number) => `12개월 동안 성사 ${won}곳 · 거절 ${lost}곳입니다.`,
  monthCalloutLabel: (month: string, diff: number) =>
    diff === 0
      ? `${month} 접촉 · 지난달과 같음`
      : `${month} 접촉 · 지난달 ${diff > 0 ? '↗ +' : '↘ '}${diff}`,
  breakdownTop: (
    process: string,
    pCount: number,
    pPercent: number,
    industry: string,
    iCount: number,
  ) =>
    `공정은 ${process} ${pCount}곳(${pPercent}%), 산업군은 ${industry} ${iCount}곳으로 가장 많습니다.`,
  breakdownProcessOnly: (process: string, pCount: number, pPercent: number) =>
    `공정은 ${process} ${pCount}곳(${pPercent}%)으로 가장 많습니다.`,
  breakdownSpread: (count: number) => `관심 기업이 ${count}개 공정에 나뉘어 있습니다.`,
  progressMoved: (total: number, moved: number, quote: number, won: number) =>
    `영업 대상 ${total}곳 가운데 ${moved}곳이 접촉 이상 진행했고, 견적·샘플 ${quote}곳 · 성사 ${won}곳입니다.`,
  progressNotContacted: (count: number) => `아직 연락하지 않은 곳이 ${count}곳 있습니다.`,
} as const;

/** #912: 접속 화면(로그인) 틀의 문구. */
export const loginTexts = {
  title: '거산 영업지원',
  subtitle: '영업의 다음 한 걸음을 함께합니다',
  companyName: '(주)거산케미칼',
  internalBadge: '내부용',
  footer: '© (주)거산케미칼 · 영업지원 에이전트',
  staffKeyPlaceholder: '아이디를 입력해 주세요',
  passwordPlaceholder: '비밀번호를 입력해 주세요',
} as const;

/** #942 상세 "지난 평가와 달라진 것"(되먹임 ① 같은 회사 반영). 점수 글자(E 등)는 쓰지 않는다(BR10.9). */
export const scoreChangeLabels = {
  title: '이전 평가 대비 변경 사항',
  reevaluatedAt: (when: string) => `${when} 다시 평가`,
  score: (before: number, after: number) => `평가점수 ${before} → ${after}`,
  classification: (before: string, after: string) => `분류 ${before} → ${after}`,
  item: (label: string, before: string, after: string) => `${label} ${before} → ${after}점`,
  noValue: '--',
  recordsTitle: '평가 사이에 등록한 기록',
  ruleChanged: '지난 평가 뒤 규칙 설정도 바뀌었습니다. 차이의 일부는 규칙 때문일 수 있습니다.',
  hint: '등록한 기록이 이 기업의 평가 점수에 반영되었습니다.',
  /** 그 사이 남긴 기록이 없으면(자료·규칙이 바뀌어 프로그램이 다시 평가) 기록 덕분이라고 말하지 않는다. */
  hintNoRecords: '추가 기록은 없으며, 재평가 결과로 점수가 변경되었습니다.',
} as const;

/** #943 되먹임 ③: 담당자 선호를 "근거 있음" 묶음 안 순서로(영업 분석 맨 위 제안 칸 · 카드 줄). */
export const preferenceLabels = {
  title: '담당자 선호 제안',
  intro: (days: number, picked: number) =>
    `최근 ${days}일간 관심 기업에 등록하거나 접촉한 ${picked}곳에서 가장 자주 나온 조건입니다. 승인하면 근거가 확인된 후보의 표시 순위만 올라갑니다.`,
  safeguards: (days: number) =>
    `성사율이 다른 후보보다 낮지 않은 조건을 제안합니다. 승인은 ${days}일 후 자동 해제됩니다. 상위 한 자리에는 우선 조건에 맞지 않는 기업도 표시합니다.`,
  none: (picked: number, min: number, minClosed: number) =>
    picked < min
      ? `아직 제안이 없습니다. 선택한 기업 ${picked}곳 · 대상 기업이 ${min}곳 이상이면 검토합니다.`
      : `아직 제안이 없습니다. 절반 넘게 몰린 조합이 없거나, 그 조합 안·밖의 성사·거절이 아직 각 ${minClosed}곳이 안 되거나, 성사율이 다른 곳보다 낮습니다.`,
  combo: (combo: {
    kind: 'PROCESS_INDUSTRY' | 'DISTANCE';
    processName: string | null;
    industry: string | null;
    distanceKm: number | null;
  }) =>
    combo.kind === 'DISTANCE'
      ? `거산에서 ${combo.distanceKm ?? '--'}km 안`
      : `${combo.processName ?? '--'} × ${combo.industry ?? '--'}`,
  share: (picked: number, total: number, excluded: number) =>
    `대상 기업 ${total}곳 중 선택 ${picked}곳${excluded > 0 ? ` · 제외 대상 ${excluded}곳은 집계에서 제외` : ''}`,
  rate: (won: number, closed: number, otherWon: number, otherClosed: number) =>
    `성사 ${won}/${closed} · 다른 곳 ${otherWon}/${otherClosed}`,
  approve: '승인',
  approveHint: '승인은 관리자만 할 수 있습니다.',
  activeTitle: '적용 중인 우선 조건',
  active: (date: string, until: string) => `${date} 승인 · ${until}까지`,
  revoke: '적용 해제',
  failed: '처리하지 못했습니다. 다시 시도해 주세요.',
  /** 카드 "순서 조정" 줄. 예: "담당자 선호(11/26 승인 · 아연도금 × 자동차 부품) → 위로" */
  cardLine: (combo: string, date: string) => `담당자 선호(${date} 승인 · ${combo}) → 위로`,
  exploreLine: '기타 후보 검토',
} as const;

/**
 * #985 영업 분석 "상대 반응 — 거산의 강점 · 약점"(PM이 승인한 시안 2026-11-29).
 * 반응 · 좋게 본 부분 · 걸린 부분의 보기 이름은 여기 적지 않는다. 질문 파일(GET /sales-questions)의 보기 글을 쓰고,
 * 못 읽었거나 지금 질문 파일에 없는 보기면 id 그대로 보인다. 여기에는 틀 글자만 둔다.
 */
export const reactionAnalysisTexts = {
  title: '고객 반응 분석',
  /** 제목 옆: "통화 · 메일 · 대면 41건 가운데 반응을 남긴 34건" */
  basis: (contactCount: number, answeredCount: number) =>
    `통화 · 메일 · 대면 ${contactCount}건 가운데 반응을 남긴 ${answeredCount}건`,
  loading: '상대 반응을 불러오는 중',
  loadError: '상대 반응을 불러오지 못했습니다. 다른 표는 그대로 볼 수 있습니다.',
  empty:
    '상대 반응이 등록된 접촉 기록이 없습니다. 접촉을 기록할 때 반응을 선택하면 집계에 반영됩니다.',
  /** 반응을 남긴 접촉이 표본 기준보다 적은 묶음: 비율 없이 건수만. */
  smallSample: (min: number) => `반응 기록이 ${min}건 이상일 때 비율을 표시합니다.`,
  pies: {
    reaction: '반응 유형',
    good: '긍정 평가 요인',
    bad: '부정 평가 요인',
  },
  /** 파이 제목 옆: "반응을 남긴 접촉 34건" */
  reactionSub: (count: number) => `반응을 남긴 접촉 ${count}건`,
  /** 파이 제목 옆: "긍정적 14건 가운데" — 부분을 안 고른 접촉이 있으면 "긍정적 14건 가운데 부분을 고른 12건" */
  partSub: (reactionName: string, count: number, picked: number) =>
    picked < count
      ? `${reactionName} ${count}건 가운데 세부 항목을 선택한 ${picked}건`
      : `${reactionName} ${count}건 가운데`,
  pieEmpty: '해당 기록이 없습니다.',
  /** 6가지를 넘는 부분을 묶은 조각. */
  rest: '기타',
  count: (count: number) => `${count}건`,
  percent: (percent: number) => `${percent}%`,
  /** 조각에 손을 올렸을 때 · 파이를 읽어 줄 때: "가격 · 4건 · 36%" (표본이 적으면 "가격 · 4건") */
  sliceTitle: (name: string, count: number, percent: number | null) =>
    percent === null ? `${name} · ${count}건` : `${name} · ${count}건 · ${percent}%`,
  /** 파이를 읽어 주는 말의 한 토막: "긍정적 14건" */
  sliceSpoken: (name: string, count: number) => `${name} ${count}건`,
  /** 범례 묶음 이름(화면 읽기 도구용): "걸린 부분 — 누르면 어느 회사 · 접촉에서 나왔는지 펼칩니다" */
  legendLabel: (pieName: string) => `${pieName} · 선택하면 관련 기업과 접촉 기록이 표시됩니다.`,
  /** "자동차 부품만 보는 중" */
  scopeChip: (name: string) => `${name}만 보는 중`,
  scopeClear: '전체로 돌아가기',
  split: {
    title: '분류별 반응',
    industry: '산업별',
    process: '공정별',
    hintIndustry:
      '[이것만 보기]를 누르면 위 그래프가 그 산업 것만 보입니다 · 담당자가 확정한 산업 기준 · 산업이 둘인 회사의 접촉은 두 줄에 모두 셉니다',
    hintProcess:
      '[이것만 보기]를 누르면 위 그래프가 그 공정 것만 보입니다 · 회사가 맡길 수 있다고 확정한 공정 기준 · 공정이 둘인 회사의 접촉은 두 줄에 모두 셉니다',
    tableLabelIndustry: '산업별 상대 반응 표',
    tableLabelProcess: '공정별 상대 반응 표',
    columnIndustry: '산업',
    columnProcess: '공정',
    columnContacts: '접촉',
    columnReaction: '반응',
    columnTopGood: '주요 긍정 평가 요인',
    columnTopBad: '주요 부정 평가 요인',
    columnAction: '선택',
    /** 얇은 세 칸 막대 옆 글: "긍정 5 · 보통 3 · 부정 7" */
    reactionCounts: (positive: number, neutral: number, negative: number) =>
      `긍정 ${positive} · 보통 ${neutral} · 부정 ${negative}`,
    /** 막대를 읽어 주는 말. */
    reactionSpoken: (positive: number, neutral: number, negative: number) =>
      `긍정 ${positive}건, 보통 ${neutral}건, 부정 ${negative}건`,
    /** "품질·인증 3건" */
    top: (name: string, count: number) => `${name} ${count}건`,
    none: '—',
    only: '이것만 보기',
    viewing: '보는 중',
    /** 단추를 읽어 주는 말: "자동차 부품만 보기" / "자동차 부품 보는 중 — 누르면 전체로" */
    onlyLabel: (name: string) => `${name}만 보기`,
    viewingLabel: (name: string) => `${name} 보는 중 — 누르면 전체로 돌아갑니다`,
    empty: '아직 나눠 볼 줄이 없습니다.',
  },
  detail: {
    /** "걸린 부분 › 가격 · 자동차 부품 3건" (고른 묶음이 없으면 "걸린 부분 › 가격 3건") */
    title: (pieName: string, sliceName: string, scopeName: string | null, count: number) =>
      `${pieName} › ${sliceName}${scopeName ? ` · ${scopeName}` : ''} ${count}건`,
    hint: '어느 산업 · 공정에서, 어느 회사에서 나왔는지',
    byProcess: '공정별',
    byIndustry: '산업별',
    companies: '회사',
    /** "아연도금 2건" */
    part: (name: string, count: number) => `${name} ${count}건`,
    noProcess: '공정 확인 전',
    noIndustry: '산업 확인 전',
    /** 접촉 방법(시안의 말). 접촉 한 줄: "K산업(가상) 11/20 통화" */
    methods: { CALL: '통화', EMAIL: '메일', VISIT: '대면' },
    more: (hidden: number) => `더 보기 (${hidden}건)`,
    empty: '이 조각에 해당하는 접촉 줄이 없습니다.',
  },
} as const;

/**
 * #1002(PM 결정 2026-11-29) 클레임이 있었던 거래처 모아 보기.
 * 접촉 기록에서 상대 반응 "부정적" → "어느 부분이 걸렸나요?" → 클레임 보기를 고른 접촉을 말한다.
 * 보기 글("클레임(불량·납기)")은 여기 적지 않고 꼬리 질문 묶음의 보기 이름을 쓴다.
 */
/** 클레임 답의 질문 · 보기 id(examples/sales-questions.yaml, id는 바꾸지 않는다). */
export const CLAIM_ANSWER = { questionId: 'REACTION_BAD', answerId: 'CLAIM' } as const;
export const claimTexts = {
  /** [영업 분석 › 상대 반응 카드 바로 아래] 구역 제목. */
  listTitle: '클레임이 있었던 거래처',
  /** 제목 옆: "기간 안 클레임 3건 · 2곳" */
  summary: (count: number, companies: number) => `기간 안 클레임 ${count}건 · ${companies}곳`,
  /** 제목 아래 작은 글: "걸린 부분 › 클레임(불량·납기)로 남긴 접촉을 회사별로 모았습니다 · 최근 클레임부터" */
  hint: (pieName: string, answerLabel: string) =>
    `${pieName} › ${answerLabel}로 남긴 접촉을 회사별로 모았습니다 · 최근 클레임부터`,
  tableLabel: '클레임이 있었던 거래처 표',
  columnCompany: '회사',
  columnCount: '클레임',
  columnDays: '언제',
  columnParts: '산업 · 공정',
  /** 줄의 꼬리표: "클레임 2건" */
  count: (count: number) => `클레임 ${count}건`,
  /** 가장 최근 클레임: "최근 11/26 메일" */
  latest: (dayAndMethod: string) => `최근 ${dayAndMethod}`,
  /** 2건 이상일 때 나머지 날짜(작은 글): "그 전 11/12 통화 · 11/3 대면" */
  earlier: (days: string) => `그 전 ${days}`,
  noParts: '—',
  more: (hidden: number) => `더 보기 (${hidden}곳)`,
  /**
   * [기업 상세 › 머리 › 이름 옆 꼬리표]. 상세는 질문마다 가장 최근 답 하나만 받아 건수를 셀 수 없다.
   * 그래서 "n건"이 아니라 가장 최근 걸린 부분이 클레임일 때 "클레임 · 11/26"으로 보인다.
   */
  tag: (day: string | null) => (day ? `클레임 · ${day}` : '클레임'),
  /** 꼬리표에 손을 올렸을 때 · 읽어 주는 말: "가장 최근 걸린 부분이 클레임(불량·납기)입니다(11/26 접촉). 누르면 기록으로 갑니다." */
  tagTitle: (answerLabel: string, day: string | null) =>
    `가장 최근 부정 평가 요인은 ${answerLabel}입니다${day ? `(${day} 접촉)` : ''}. 선택하면 해당 접촉 기록이 표시됩니다.`,
} as const;

/**
 * [영업 분석 › 영업기회 · 예상 매출] · [영업 홈 › 숫자 네 칸 · 진행 중인 회사 표의 예상 매출 열](#1025, PM 결정 2026-11-30).
 * 새 영업기회 건수와, 담당자가 적은 예상 거래 금액의 합계 · 기대 매출 · 기대 이익. AI는 쓰지 않는다.
 * 이 화면들의 글은 이 묶음 안에만 더한다.
 */
export const dealNumbersTexts = {
  title: '영업기회 · 예상 매출',
  /** 제목 옆 작은 글. */
  hint: '기록과 담당자가 입력한 금액만으로 계산 · AI 없음',
  loading: '영업기회 · 예상 매출을 불러오는 중입니다',
  loadError: '영업기회 · 예상 매출을 불러오지 못했습니다',
  retry: '다시 읽기',
  empty:
    '아직 진행 중인 회사가 없습니다 · 기업 상세의 "예상 거래"에 금액을 적으면 여기에 합쳐집니다',
  /** "4건" */
  count: (count: number) => `${count}건`,
  /** "12곳" */
  places: (count: number) => `${count}곳`,
  dash: '—',

  // ── [영업 분석 › 영업기회 · 예상 매출 › 숫자 다섯 칸]
  tilesLabel: '영업기회 · 예상 매출 숫자',
  tileNew: '새 영업기회',
  /** 기간을 골랐을 때: "기간 안" / "기간 안 · 앞 기간 6건"(앞 기간은 양끝을 다 골랐을 때만) */
  tileNewInPeriod: (previous: number | null) =>
    previous === null ? '기간 안' : `기간 안 · 앞 기간 ${previous}건`,
  /** 기간을 안 골랐을 때: "이번 달 · 지난달 2건" */
  tileNewThisMonth: (lastMonth: number) => `이번 달 · 지난달 ${lastMonth}건`,
  tileRevenue: '예상 매출 (진행 중)',
  /** "9곳 · 3곳은 아직 없음" / 모두 적었으면 "12곳" */
  tileRevenueSub: (filled: number, missing: number) =>
    missing > 0 ? `${filled}곳 · ${missing}곳은 아직 없음` : `${filled}곳`,
  tileProfit: '예상 이익',
  /** "원가를 적은 7곳만" */
  tileProfitSub: (count: number) => `원가를 적은 ${count}곳만`,
  tileExpectedRevenue: '기대 매출',
  tileExpectedProfit: '기대 이익',
  tileExpectedSub: '성사율을 곱한 값',
  /** 숫자 칸 아래 한 줄. */
  nowNote: '예상 매출·기대값은 기간과 상관없이 지금 기준입니다',

  // ── [영업 분석 › 영업기회 · 예상 매출 › 단계별로 보기 표]
  stepTitle: '단계별로 보기',
  /** "진행 중 12곳 · 금액은 회사마다 가장 최근에 적은 값" */
  stepHint: (companies: number) => `진행 중 ${companies}곳 · 금액은 회사마다 가장 최근에 적은 값`,
  stepTableLabel: '단계별 예상 매출 · 기대 매출 표',
  columnStep: '영업 단계',
  columnCompanies: '회사',
  columnFilled: '금액 입력 기업 수',
  columnRevenue: '예상 매출',
  columnProfit: '예상 이익',
  columnRatio: '단계별 성사율',
  columnExpectedRevenue: '기대 매출',
  columnExpectedProfit: '기대 이익',
  totalRow: '합계',
  /** 성사율 옆 작은 글: "10곳 중 5" */
  ratioBasis: (closed: number, won: number) => `${closed}곳 중 ${won}`,
  /** 표본이 적어 성사율을 내지 않을 때의 꼬리표: "판단 보류 · 표본 6곳" */
  ratioHeld: (closed: number) => `성사율 산정 보류 · 표본 ${closed}곳`,
  /** 판단 보류 안내의 단계 조각: "방문·샘플 2곳" */
  heldPart: (stepName: string, count: number) => `${stepName} ${count}곳`,
  /** 표본이 최소 기준에 미달하여 성사율을 산정하지 않은 단계와 예상 매출. */
  heldNotice: (parts: string, revenue: string, minSample: number) =>
    `${parts}(예상 매출 ${revenue})은 성사율 표본이 ${minSample}곳 미만이라 기대 매출에서 제외했습니다.`,
  /** "금액을 안 적은 진행 중 회사 3곳:" */
  missingLead: (count: number) => `예상 금액 미입력 기업 ${count}곳`,
  /** 이름을 다 보이지 못할 때: "외 4곳" */
  missingMore: (count: number) => `외 ${count}곳`,
  /** 회사 이름 링크를 읽어 주는 말: "G정공 기업 상세에서 예상 금액 적기" */
  missingLinkLabel: (name: string) => `${name} 기업 상세에서 예상 금액 적기`,
  /** "보류 2곳의 예상 매출 8,000만은 합계에 넣지 않았습니다" */
  onHoldNote: (count: number, revenue: string) =>
    `보류 상태인 기업 ${count}곳의 예상 매출 ${revenue}을 합계에서 제외했습니다.`,

  // ── [영업 분석 › 영업기회 · 예상 매출 › 오른쪽: 달마다 새 영업기회 · 성사한 곳]
  monthlyTitle: '새 영업기회',
  /** "6월" */
  monthLabel: (yearMonth: string) => `${Number(yearMonth.slice(5))}월`,
  /** 그림을 읽어 주는 말의 조각: "6월 1건" */
  monthlyPart: (month: string, count: number) => `${month} ${count}건`,
  /** 그림을 읽어 주는 말: "새 영업기회: 6월 1건, 7월 2건" */
  monthlyAria: (parts: string) => `새 영업기회: ${parts}`,
  wonLead: '성사 기업',

  // ── [영업 분석 › 영업기회 · 예상 매출 › 숫자를 내는 방법(접힘)]
  methodTitle: '지표 산정 기준',
  /** 성사율을 세는 범위: 365일이면 "최근 12개월", 아니면 "최근 90일" */
  methodWindow: (days: number) => (days === 365 ? '최근 12개월' : `최근 ${days}일`),
  methodNewTerm: '새 영업기회 1건',
  methodNew: (stepName: string) =>
    `해당 월에 "${stepName}" 단계에 처음 진입한 기업 1곳입니다. 단순 접촉 기업은 제외합니다.`,
  methodAmountTerm: '예상 매출 · 예상 원가 · 단가',
  methodAmount:
    '담당자가 기업 상세에 입력한 값입니다. 수정할 때마다 변경 날짜와 이전 값이 저장됩니다.',
  methodProfitTerm: '예상 이익',
  methodProfit: '예상 매출 − 예상 원가. 예상 원가 미입력 기업은 집계에서 제외합니다.',
  methodRatioTerm: '성사율',
  methodRatio: (window: string, minSample: number) =>
    `해당 단계까지 도달한 기업 중 ${window} 동안 성사 또는 거절이 확정된 기업의 성사 비율입니다. 표본이 ${minSample}곳 미만이면 성사율 산정을 보류합니다.`,
  methodExpectedTerm: '기대 매출 · 기대 이익',
  methodExpected: '예상 매출과 예상 이익에 단계별 성사율을 곱합니다.',

  // ── [영업 홈 › 진행 중인 회사 표 바로 위 숫자 네 칸]
  homeLabel: '영업 현황',
  homeNew: '이번 달 새 영업기회',
  /** "지난달 2건 · 수요 확인까지 간 회사" */
  homeNewSub: (lastMonth: number, stepName: string) =>
    `지난달 ${lastMonth}건 · ${stepName}까지 간 회사`,
  homeRevenue: '진행 중 예상 매출',
  /** "12곳 가운데 9곳이 적음" */
  homeRevenueSub: (companies: number, filled: number) => `${companies}곳 가운데 ${filled}곳이 적음`,
  homeExpectedRevenue: '기대 매출',
  homeExpectedRevenueSub: '예상 매출 × 단계별 성사율',
  /** 성사율을 못 낸 단계의 회사가 있을 때: "판단 보류 2곳은 빼고" */
  homeExpectedHeldSub: (count: number) => `성사율 산정 보류 ${count}곳 제외`,
  homeExpectedProfit: '기대 이익',
  homeExpectedProfitSub: '(매출 − 원가) × 성사율',
  homeLink: '영업 분석에서 자세히 →',

  // ── [영업 홈 › 진행 중인 회사 표 › 맨 오른쪽 열]
  tableColumn: '예상 연 매출',
  tableNone: '없음',
  tableWrite: '적기 →',
  /** [적기 →]를 읽어 주는 말: "K산업 예상 연 매출 적기" */
  tableWriteLabel: (name: string) => `${name} 예상 연 매출 적기`,
  /** 표가 좁아 열 대신 단계 아래 둘째 줄로 보일 때: "예상 8,000만" */
  tableLineAmount: (amount: string) => `예상 ${amount}`,
  /** 표가 좁을 때 금액을 안 적은 회사의 둘째 줄 링크. */
  tableLineWrite: '금액 적기 →',
} as const;
