// #921(PM 결정 2026-11-25): 영업 홈 "누가 봐도 · 진행 중인 회사" 표.
// 다른 사람이 봐도 회사마다 지금 단계 · 누가 마지막으로 접촉했나 · 다음 할 일이 펼치지 않고 보이게 한다.
//   회사 | 단계 | 담당 | 마지막 접촉 "11/20 대면 · 5일 전" | 다음 일정 "11/25 방문" / "⚠ 다음 일정 없음 · 멈춤"
// #972(새 디자인): 제목 줄 오른쪽에 거르기 단추(고른 단추 = 강조 연한 바탕), 멈춘 회사는 노란 줄 대신
//   회사 이름 옆 "멈춘 회사" 주의 꼬리표, 단계 꼬리표는 보라(성사만 초록, 미접촉·보류는 중립).
// 기본은 접촉 · 견적·샘플 · 성사 칸의 회사. 맨 위 단계 칩을 누르면 그 단계(미접촉·보류 포함)만 보인다.
// 데이터는 대시보드 응답의 progressCompanies(#800, #921 칸 더함) 그대로다. 메모·연락처는 오지 않는다.
// 순서: 멈춘 회사 → 다음 일정 가까운 순 → 마지막 접촉 오래된 순 → 이름.
// #983(PM이 고른 시안 2026-11-28):
//   - 카드 머리 아래에 작은 단계 칸(stages)을 끼운다. 맨 위에 따로 있던 큰 단계 카드 5칸을 이 카드로 합쳤다.
//   - 다음 일정 칸에서 바로 일정을 잡고 바꾼다: 일정이 없으면 "일정 없음" + [일정 잡기], 있으면 지금 글 + [바꾸기].
//     누르면 그 줄의 같은 칸 아래에 바로 일정 잡기 칸(ScheduleQuickEdit)이 펴진다. 한 번에 한 줄만 펴진다.
//     보기 전용 · 담당자를 고르기 전에는 단추가 눌리지 않고 표 위에 "먼저 담당자를 고르세요"가 보인다.
// #992(PM이 고른 수정안 3, 2026-11-29):
//   - 영업 단계 칸 묶음(stages)을 제목 줄 안, 제목 "진행 중인 회사 12곳" 바로 옆에 둔다. 거르기 단추는 같은 줄 오른쪽 끝
//     (좁으면 다음 줄로 내려간다). #983에서는 제목 줄 아래 한 줄을 통째로 썼다.
//   - 제목 줄 아래 설명 한 줄: "영업 단계 칸을 누르면 아래 목록이 그 단계 회사만 보입니다 · 지금 "접촉" 4곳을 보는 중
//     [모든 단계 보기] · 숫자 옆 "+2"는 이번 주에 들어온 곳". 가운데는 단계를 골랐을 때만, 끝은 "+n" 꼬리표가 보일 때만.
//     (#983의 칸 옆 안내 글과 표 위 "○○만 보는 중" 줄을 이 한 줄로 합쳤다.)
// #1011(PM 결정 2026-11-29): 표는 5줄 높이로 보이고 나머지 줄은 표 안에서 아래로 넘겨 본다(영업 홈이 한 화면에 들어오게).
//   - 줄은 모두 그린다. 줄이 5곳을 넘으면 표 상자 높이를 "제목 줄 + 앞 5줄"로 묶는다. 줄 높이는 줄마다 달라서
//     (꼬리표 · 펴진 일정 잡기 칸) 고정 값이 아니라 화면에서 재서 정하고, 줄 · 걸러 보기 · 일정 잡기 칸 · 창 크기가 바뀌면 다시 잰다.
//   - 제목 줄은 넘겨도 위에 붙어 있다. 표 아래에 "아래로 넘기면 나머지 n곳이 보입니다" 한 줄.
//   - 전에는 앞 8곳만 그리고 [모두 보기 (n곳)] · [접기] 단추로 폈다(펴면 영업 홈이 다시 길어졌다).
// #1025(PM 결정 2026-11-30): 맨 오른쪽에 "예상 연 매출" 열. 담당자가 기업 상세 "예상 거래"에 적은 지금 값을 보이고,
//   안 적은 회사는 "없음" + [적기 →](그 회사 기업 상세의 그 칸으로). 값은 영업 홈이 따로 읽어 넘겨준다(estimates).
//   못 읽었거나 읽는 중이면 이 열을 아예 그리지 않는다(표는 전과 같은 모습). 열이 보이면 표 최소 폭을 그만큼 넓힌다.
//   표 상자가 좁으면(오른쪽 영업 코치 칸이 열린 노트북) 열 하나가 더 들어가지 않아 표가 옆으로 넘친다. 그때는 열 대신
//   단계 꼬리표 아래 작은 둘째 줄("예상 8,000만" / [금액 적기 →])로 보인다. 상자 폭은 화면에서 재고, 창 크기가 바뀌면 다시 잰다.
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from 'antd';
import type { Dashboard, ProgressBandKey, ProgressCompany } from '../../api/dashboardTypes';
import { contactMethodLabels, dashboardTexts as t, dealNumbersTexts } from '../../labels/ko';
import {
  accent,
  choiceChip,
  colors,
  homePalette,
  homeProgressTable,
  radius,
  spacing,
  tagPalette,
  typography,
} from '../../theme/tokens';
import { formatManwon } from '../../utils/manwon';
import { dealEstimatePath } from '../analysis/DealTile';
import ScheduleQuickEdit from '../schedule/ScheduleQuickEdit';
import { daysBetween } from './ProgressCompanyList';
import { stageName } from './StageChips';

/** 단계를 고르지 않았을 때 보이는 칸. */
export const DEFAULT_BANDS: ProgressBandKey[] = ['IN_CONTACT', 'QUOTE_SAMPLE', 'WON'];

/**
 * #972: 단계 꼬리표 색. 접촉 · 견적·샘플 = 강조(보라), 성사 = 확인(초록), 미접촉·보류 = 중립.
 * 주의색은 뜻이 있을 때만(멈춘 회사 · 지난 일정) 쓰므로 견적·샘플에 쓰지 않는다.
 */
export const STAGE_COLORS: Record<ProgressBandKey, { bg: string; fg: string }> = {
  NOT_CONTACTED: tagPalette.neutral,
  IN_CONTACT: tagPalette.accent,
  QUOTE_SAMPLE: tagPalette.accent,
  WON: tagPalette.ok,
  ON_HOLD: tagPalette.neutral,
};

type Filter = 'all' | 'mine' | 'stalled';

export interface TableRow extends ProgressCompany {
  band: ProgressBandKey;
}

function monthDay(value: string): string {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${Number(match[1])}/${Number(match[2])}` : value;
}

/** 칸별 회사를 한 표 줄로 모으고 정렬한다. */
export function tableRows(
  companies: Dashboard['progressCompanies'],
  bands: ProgressBandKey[],
): TableRow[] {
  const rows = bands.flatMap((band) => (companies?.[band] ?? []).map((row) => ({ ...row, band })));
  const far = '9999-12-31';
  return rows.sort(
    (a, b) =>
      Number(b.stalled) - Number(a.stalled) ||
      (a.nextScheduleAt ?? far).localeCompare(b.nextScheduleAt ?? far) ||
      (a.lastContactAt ?? far).localeCompare(b.lastContactAt ?? far) ||
      a.customerName.localeCompare(b.customerName, 'ko') ||
      a.oppId.localeCompare(b.oppId),
  );
}

export function lastContactText(row: ProgressCompany, today: string): string {
  if (!row.lastContactAt) return t.tableNoContact;
  const method = row.lastContactMethod ? contactMethodLabels[row.lastContactMethod] : null;
  const days = daysBetween(row.lastContactAt, today);
  return [
    [monthDay(row.lastContactAt), method].filter(Boolean).join(' '),
    days === null ? null : t.tableDaysAgo(days),
  ]
    .filter(Boolean)
    .join(' · ');
}

function NextCell({ row, today }: { row: ProgressCompany; today: string }): ReactNode {
  const warn = { color: homePalette.orangeText, fontWeight: 600 } as const;
  if (row.nextScheduleAt && row.nextScheduleAt < today) {
    return <span style={warn}>{t.tableOverdue(monthDay(row.nextScheduleAt))}</span>;
  }
  if (row.nextScheduleAt) {
    return [monthDay(row.nextScheduleAt), row.nextScheduleNote].filter(Boolean).join(' ');
  }
  // 일정이 없다: 멈춘 회사는 주의색으로 굵게, 그 밖은 보조 글자색.
  return (
    <span style={row.stalled ? warn : { color: colors.textSecondary }}>{t.progressNoSchedule}</span>
  );
}

const th: CSSProperties = {
  textAlign: 'left',
  fontSize: typography.fontSizeSecondary,
  color: colors.textDimmed,
  fontWeight: 400,
  padding: '8px 10px',
  borderBottom: `1px solid ${colors.borderSecondary}`,
  whiteSpace: 'nowrap',
  // #1011: 표 안에서 아래로 넘겨도 제목 줄은 위에 붙어 있다. 카드와 같은 바탕색으로 덮어 아래 줄 글이 비치지 않게 한다.
  position: 'sticky',
  top: 0,
  zIndex: 1,
  background: colors.bgContainer,
};

/**
 * #1011 넘겨 보는 표 상자의 높이 = 제목 줄 + 앞 `count`줄의 실제 높이(px).
 * 줄 높이는 줄마다 다르다(꼬리표 · 펴진 일정 잡기 칸). 0이면 아직 잴 수 없는 것이다(그리기 전 · 화면 없는 환경).
 */
function shownHeight(box: HTMLElement, count: number): number {
  const head = box.querySelector<HTMLElement>('thead');
  const lines = Array.from(box.querySelectorAll<HTMLElement>('tbody > tr')).slice(0, count);
  return (head?.offsetHeight ?? 0) + lines.reduce((sum, line) => sum + line.offsetHeight, 0);
}

/**
 * 상자에 줄 높이. 보통은 제목 줄 + 앞 줄들이지만, 펴진 일정 잡기 칸이 그보다 길면 그 줄이 다 보일 만큼
 * 키운다(아래쪽 줄에서 폈을 때 칸 아랫부분이 상자에 잘리지 않게, #1011). 못 쟀으면 0.
 */
function wantedHeight(box: HTMLElement, rowsShown: number): number {
  const base = shownHeight(box, rowsShown);
  if (base <= 0) return 0;
  const line = box.querySelector<HTMLElement>('tr[data-editing="true"]');
  if (!line) return base;
  const head = box.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0;
  return Math.max(base, head + line.offsetHeight);
}

const td: CSSProperties = {
  padding: '12px 10px',
  borderBottom: `1px solid ${colors.borderSecondary}`,
  verticalAlign: 'middle',
};

export default function ProgressTable({
  companies,
  today,
  stage,
  onClearStage,
  staffKey,
  badge = null,
  stages = null,
  stagesLegend = null,
  onReload,
  estimates = null,
}: {
  companies: Dashboard['progressCompanies'];
  /** 오늘(YYYY-MM-DD, 한국). */
  today: string;
  /** 작은 단계 칸으로 고른 단계. 없으면 기본 칸들. */
  stage: ProgressBandKey | null;
  onClearStage: () => void;
  /** 기록할 수 있는 고른 담당자. 있으면 [내 회사만]이 보이고 일정 단추가 눌린다. 없으면(보기 전용 · 미선택) 잠긴다. */
  staffKey: string | null;
  badge?: ReactNode;
  /** #983 → #992 제목 바로 옆 영업 단계 칸 묶음(StageChips). 회사 목록이 없어도(옛 서버) 이 칸은 보인다. */
  stages?: ReactNode;
  /** #992 단계 칸 꼬리표 풀이(숫자 옆 "+2"는 …). 단계 칸에 "+n" 꼬리표가 보일 때만 준다. 설명 줄 끝에 붙는다. */
  stagesLegend?: string | null;
  /** #983 일정 저장이 그 사이 다른 기록 때문에 막혔을 때 [다시 읽기]가 부른다(영업 홈 다시 읽기). */
  onReload?: () => void;
  /**
   * #1025 회사별 지금 예상 연 매출(만 원): { 회사 번호: 금액 }. 주면 맨 오른쪽에 "예상 연 매출" 열이 생기고,
   * 여기에 없는 회사는 "없음" + [적기 →]로 보인다. 안 주거나 null이면(못 읽음 · 읽는 중) 열을 그리지 않는다.
   */
  estimates?: Record<string, number> | null;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  // 바로 일정 잡기 칸을 편 줄(단계-회사 번호). 한 번에 한 줄만.
  const [editing, setEditing] = useState<string | null>(null);
  // #1011 넘겨 보는 표 상자와 그 높이(제목 줄 + 앞 5줄을 잰 값). null이면 높이를 묶지 않는다.
  const scrollRef = useRef<HTMLDivElement>(null);
  const [boxHeight, setBoxHeight] = useState<number | null>(null);
  const hasTable = companies !== undefined;
  const showEstimates = estimates !== null && estimates !== undefined;
  // #1025: 표 상자가 좁으면 열 대신 단계 아래 둘째 줄로 보인다(아래에서 상자 폭을 재서 정한다).
  const [estimateStacked, setEstimateStacked] = useState(false);
  const every = tableRows(companies, stage ? [stage] : DEFAULT_BANDS);
  const rows = every.filter((row) =>
    filter === 'stalled'
      ? row.stalled
      : filter === 'mine'
        ? row.lastContactStaffKey === staffKey
        : true,
  );
  const rowsShown = homeProgressTable.rowsShown;
  // 줄이 5곳을 넘을 때만 높이를 묶고 넘겨 본다. 5곳 이하면 전과 같은 모습이다.
  const scrolls = hasTable && rows.length > rowsShown;
  // 높이를 정하는 앞 줄들이 바뀌었는지(줄 수 · 걸러 보기 · 순서). 바뀌면 다시 잰다.
  const measuredRows = rows
    .slice(0, rowsShown)
    .map((row) => `${row.band}-${row.oppId}`)
    .join('|');
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !scrolls) {
      setBoxHeight(null);
      return undefined;
    }
    const measure = () => {
      const height = wantedHeight(box, rowsShown);
      // 좁은 화면에서 상자 아래에 가로 넘김 막대가 생기면 그 두께만큼 더한다(막대가 5번째 줄을 가리지 않게).
      const bar = Math.max(0, box.offsetHeight - box.clientHeight);
      // 잰 값이 0이면 높이를 묶지 않는다: 줄이 가려지는 것보다 길게 보이는 편이 낫다.
      setBoxHeight(height > 0 ? height + bar : null);
    };
    measure();
    // 창 크기가 바뀌어 글이 줄바꿈되거나 줄 내용이 바뀌면 표 높이가 바뀐다. 그때도 다시 잰다.
    const table = box.querySelector('table');
    if (typeof ResizeObserver === 'undefined' || !table) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(table);
    return () => observer.disconnect();
    // 예상 연 매출 열 · 둘째 줄이 생기거나 사라지면 줄 높이가 달라질 수 있어 다시 잰다.
  }, [scrolls, rowsShown, measuredRows, editing, showEstimates, estimateStacked]);
  // #1025: 예상 연 매출을 열로 둘지, 단계 아래 둘째 줄로 둘지. 표 상자 폭이 기준보다 좁으면 둘째 줄이다.
  // 폭을 잴 수 없으면(0: 그리기 전 · 화면 없는 환경) 열로 둔다. 상자 폭은 카드 폭을 따르므로 이 선택이 폭을 다시 바꾸지 않는다.
  const hasRows = hasTable && rows.length > 0;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || !showEstimates) {
      setEstimateStacked(false);
      return undefined;
    }
    const check = () => {
      const width = box.clientWidth;
      setEstimateStacked(width > 0 && width < homeProgressTable.estimateColumnFrom);
    };
    check();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(check);
    observer.observe(box);
    return () => observer.disconnect();
  }, [showEstimates, hasRows]);
  const estimateColumn = showEstimates && !estimateStacked;
  // 아래쪽 줄(6번째부터)에서 일정 잡기 칸을 펴면 상자 아래로 내려가 안 보일 수 있다. 그 줄이 보이게 상자 안에서만 넘긴다.
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || editing === null || boxHeight === null) return;
    // 방금 편 줄 때문에 상자 높이가 바뀌는 중이면(앞 5줄 안에서 폄) 새 높이가 적용된 뒤에 맞춘다.
    const bar = Math.max(0, box.offsetHeight - box.clientHeight);
    if (wantedHeight(box, rowsShown) + bar !== boxHeight) return;
    const line = box.querySelector<HTMLElement>('tr[data-editing="true"]');
    if (!line) return;
    const headHeight = box.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0;
    // 제목 줄이 위에 붙어 있으므로 줄의 윗부분은 제목 줄 바로 아래까지만 올린다.
    const top = Math.max(0, line.offsetTop - headHeight);
    const bottom = line.offsetTop + line.offsetHeight;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bottom > box.scrollTop + box.clientHeight) {
      box.scrollTop = Math.min(top, bottom - box.clientHeight);
    }
  }, [editing, boxHeight, rowsShown]);
  // 실제로 높이를 묶었을 때만 "넘겨 보기" 안내 · 초점 · 이름을 붙인다(묶지 못했으면 줄이 모두 보이므로).
  const limited = scrolls && boxHeight !== null;
  if (companies === undefined && !stages) return null;
  const filters: Filter[] = staffKey ? ['all', 'mine', 'stalled'] : ['all', 'stalled'];
  const filterName = {
    all: t.tableFilterAll,
    mine: t.tableFilterMine,
    stalled: t.tableFilterStalled,
  };
  // #992 설명 줄: 누르면 무엇이 되는지(단계 칸이 있을 때) · 지금 보는 단계(골랐을 때) · 꼬리표 풀이(꼬리표가 보일 때).
  const hintParts: Array<{ key: string; node: ReactNode }> = [];
  if (stages) hintParts.push({ key: 'how', node: t.stageCellHint });
  if (hasTable && stage) {
    hintParts.push({
      key: 'now',
      node: (
        <span data-testid="dashboard-progress-stage">
          {t.tableStageOnly(stageName(stage), every.length)}{' '}
          {/* 설명 줄 글 크기 · 높이에 맞춘다(단추 때문에 줄이 높아지지 않게). */}
          <Button
            type="link"
            size="small"
            onClick={onClearStage}
            style={{ height: 'auto', padding: 0, fontSize: 'inherit' }}
          >
            {t.tableStageClear}
          </Button>
        </span>
      ),
    });
  }
  if (stages && stagesLegend) hintParts.push({ key: 'legend', node: stagesLegend });

  return (
    <section
      id="dashboard-progress-table"
      aria-labelledby="dashboard-progress-table-title"
      data-testid="dashboard-progress-table"
      style={{
        display: 'grid',
        gap: 8,
        background: colors.bgContainer,
        border: `1px solid ${colors.borderSecondary}`,
        borderRadius: radius.card,
        padding: spacing.cardPadding,
      }}
    >
      {/* #972 → #992(시안): 제목 · 곳 수 | 영업 단계 칸 묶음 | 거르기 단추(오른쪽 끝). 좁으면 차례로 다음 줄로 내려간다. */}
      <div
        data-testid="dashboard-progress-head"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 12px', alignItems: 'center' }}
      >
        <h2
          id="dashboard-progress-table-title"
          style={{ fontSize: typography.fontSizeCardTitle, margin: 0 }}
        >
          {badge}
          {t.tableTitle}
          {hasTable ? (
            <>
              {' '}
              <small
                data-testid="dashboard-progress-table-count"
                style={{
                  fontSize: typography.fontSizeSecondary,
                  color: colors.textDimmed,
                  fontWeight: 400,
                }}
              >
                {t.tableCount(every.length)}
              </small>
            </>
          ) : null}
        </h2>
        {stages}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            alignItems: 'center',
            marginLeft: 'auto',
          }}
        >
          {(hasTable ? filters : []).map((key) => {
            const chip = filter === key ? choiceChip.selected : choiceChip.idle;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                data-testid={`dashboard-progress-filter-${key}`}
                style={{
                  cursor: 'pointer',
                  font: 'inherit',
                  fontSize: typography.fontSizeSecondary,
                  fontWeight: filter === key ? choiceChip.selected.fontWeight : 400,
                  padding: '4px 12px',
                  borderRadius: radius.controlSm,
                  border: `1px solid ${chip.border}`,
                  background: chip.bg,
                  color: chip.fg,
                }}
              >
                {filterName[key]}
              </button>
            );
          })}
        </div>
      </div>
      {hintParts.length > 0 ? (
        <p
          data-testid="dashboard-stage-hint"
          style={{
            margin: 0,
            fontSize: typography.fontSizeSecondary - 1,
            color: colors.textDimmed,
          }}
        >
          {hintParts.map((part, index) => (
            <Fragment key={part.key}>
              {index > 0 ? ' · ' : null}
              {part.node}
            </Fragment>
          ))}
        </p>
      ) : null}
      {/* 일정 단추가 잠겨 있는 까닭. 보일 줄이 있을 때만 알린다. */}
      {hasTable && rows.length > 0 && staffKey === null ? (
        <span
          id="dashboard-progress-pick-staff"
          data-testid="dashboard-progress-pick-staff"
          style={{ fontSize: typography.fontSizeSecondary, color: colors.textSecondary }}
        >
          {t.tablePickStaffFirst}
        </span>
      ) : null}
      {!hasTable ? null : rows.length === 0 ? (
        <p
          data-testid="dashboard-progress-table-empty"
          style={{ margin: 0, color: colors.textSecondary }}
        >
          {t.tableEmpty}
        </p>
      ) : (
        <div
          ref={scrollRef}
          data-testid="dashboard-progress-scroll"
          // 줄이 5곳을 넘으면 키보드로도 넘길 수 있게 한다(상자에 초점 → 화살표 · PageDown).
          {...(limited ? { tabIndex: 0, role: 'region', 'aria-label': t.tableScrollLabel } : {})}
          style={{
            overflowX: 'auto',
            ...(limited ? { maxHeight: boxHeight, overflowY: 'auto' } : {}),
          }}
        >
          {/* 테두리를 칸마다 따로 둔다(separate): 합친 테두리(collapse)는 위에 붙은 제목 줄을 따라오지 않아 넘길 때 밑줄이 사라진다. */}
          <table
            style={{
              width: '100%',
              borderCollapse: 'separate',
              borderSpacing: 0,
              minWidth:
                homeProgressTable.minWidth +
                (estimateColumn ? homeProgressTable.estimateColumnWidth : 0),
            }}
          >
            <thead>
              <tr>
                <th style={th}>{t.tableColumns.company}</th>
                <th style={th}>{t.tableColumns.stage}</th>
                <th style={th}>{t.tableColumns.staff}</th>
                <th style={th}>{t.tableColumns.last}</th>
                {/* 다음 일정 칸은 바로 일정 잡기 칸이 펴질 자리라 넉넉히 잡는다. */}
                <th style={{ ...th, width: '34%' }}>{t.tableColumns.next}</th>
                {estimateColumn ? (
                  <th
                    data-testid="dashboard-progress-estimate-head"
                    style={{ ...th, textAlign: 'right' }}
                  >
                    {dealNumbersTexts.tableColumn}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const palette = STAGE_COLORS[row.band];
                const rowKey = `${row.band}-${row.oppId}`;
                const open = editing === rowKey;
                // 일정 잡기 칸이 펴진 줄은 다른 칸 글이 위쪽에 붙게 한다(아래로 길어지므로).
                const cell: CSSProperties = open ? { ...td, verticalAlign: 'top' } : td;
                // #1025: 이 회사의 지금 예상 연 매출(만 원). 안 적었으면 undefined(0도 적은 값이다).
                const amount = showEstimates ? estimates[row.oppId] : undefined;
                return (
                  <tr
                    key={rowKey}
                    data-testid="dashboard-progress-row"
                    data-stalled={row.stalled ? 'true' : undefined}
                    data-editing={open ? 'true' : undefined}
                  >
                    <td style={{ ...cell, fontWeight: 600, whiteSpace: 'nowrap' }}>
                      <Link
                        to={`/opportunities/${encodeURIComponent(row.oppId)}`}
                        style={{ color: colors.text }}
                      >
                        {row.customerName}
                      </Link>
                      {row.stalled ? (
                        <span
                          data-testid="dashboard-progress-stalled-tag"
                          style={{
                            display: 'inline-block',
                            marginLeft: 8,
                            padding: '1px 9px',
                            borderRadius: radius.tag,
                            background: tagPalette.warn.bg,
                            color: tagPalette.warn.fg,
                            fontSize: typography.fontSizeSecondary - 1,
                            fontWeight: 400,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {t.tableStalledTag}
                        </span>
                      ) : null}
                    </td>
                    <td style={cell}>
                      <span
                        data-testid="dashboard-progress-stage-tag"
                        style={{
                          display: 'inline-block',
                          padding: '1px 9px',
                          borderRadius: radius.tag,
                          background: palette.bg,
                          color: palette.fg,
                          fontSize: typography.fontSizeSecondary,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {stageName(row.band)}
                      </span>
                      {/* #1025: 표가 좁을 때는 열 대신 여기 둘째 줄로 보인다. */}
                      {showEstimates && estimateStacked ? (
                        <div
                          data-testid="dashboard-progress-estimate-line"
                          title={dealNumbersTexts.tableColumn}
                          style={{
                            marginTop: 4,
                            fontSize: typography.fontSizeSecondary - 1,
                            color: colors.textSecondary,
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {typeof amount === 'number' ? (
                            dealNumbersTexts.tableLineAmount(formatManwon(amount))
                          ) : (
                            <Link
                              to={dealEstimatePath(row.oppId)}
                              aria-label={dealNumbersTexts.tableWriteLabel(row.customerName)}
                              data-testid="dashboard-progress-estimate-write"
                              style={{ color: accent.text }}
                            >
                              {dealNumbersTexts.tableLineWrite}
                            </Link>
                          )}
                        </div>
                      ) : null}
                    </td>
                    <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                      {row.lastContactStaffName ?? (
                        <span style={{ color: colors.textSecondary }}>—</span>
                      )}
                    </td>
                    <td
                      style={{ ...cell, whiteSpace: 'nowrap' }}
                      data-testid="dashboard-progress-last"
                    >
                      {lastContactText(row, today)}
                    </td>
                    <td style={cell} data-testid="dashboard-progress-next">
                      <span
                        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}
                      >
                        <span data-testid="dashboard-progress-next-text">
                          <NextCell row={row} today={today} />
                        </span>
                        <button
                          type="button"
                          disabled={staffKey === null}
                          aria-expanded={open}
                          aria-label={
                            row.nextScheduleAt
                              ? t.tableScheduleChangeLabel(row.customerName)
                              : t.tableScheduleNewLabel(row.customerName)
                          }
                          aria-describedby={
                            staffKey === null ? 'dashboard-progress-pick-staff' : undefined
                          }
                          title={staffKey === null ? t.tablePickStaffFirst : undefined}
                          onClick={() => setEditing(open ? null : rowKey)}
                          data-testid="dashboard-progress-schedule-button"
                          style={{
                            cursor: staffKey === null ? 'not-allowed' : 'pointer',
                            font: 'inherit',
                            fontSize: typography.fontSizeSecondary - 1,
                            padding: '3px 10px',
                            borderRadius: radius.controlSm,
                            border: `1px solid ${colors.borderSecondary}`,
                            background: colors.bgContainer,
                            color: staffKey === null ? colors.textDimmed : colors.text,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.nextScheduleAt ? t.tableScheduleChange : t.tableScheduleNew}
                        </button>
                      </span>
                      {open ? (
                        <div style={{ marginTop: 8 }}>
                          <ScheduleQuickEdit
                            oppId={row.oppId}
                            currentScheduleAt={row.nextScheduleAt}
                            currentScheduleNote={row.nextScheduleNote}
                            today={today}
                            onSaved={() => setEditing(null)}
                            onCancel={() => setEditing(null)}
                            onReload={onReload}
                          />
                        </div>
                      ) : null}
                    </td>
                    {estimateColumn ? (
                      <td
                        data-testid="dashboard-progress-estimate"
                        style={{
                          ...cell,
                          textAlign: 'right',
                          whiteSpace: 'nowrap',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {typeof amount === 'number' ? (
                          formatManwon(amount)
                        ) : (
                          <>
                            <span style={{ color: colors.textDimmed }}>
                              {dealNumbersTexts.tableNone}
                            </span>{' '}
                            <Link
                              to={dealEstimatePath(row.oppId)}
                              aria-label={dealNumbersTexts.tableWriteLabel(row.customerName)}
                              data-testid="dashboard-progress-estimate-write"
                              style={{
                                color: accent.text,
                                fontSize: typography.fontSizeSecondary,
                              }}
                            >
                              {dealNumbersTexts.tableWrite}
                            </Link>
                          </>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {limited ? (
        <span
          data-testid="dashboard-progress-scroll-hint"
          style={{
            textAlign: 'right',
            fontSize: typography.fontSizeSecondary - 1,
            color: colors.textDimmed,
          }}
        >
          {t.tableScrollHint(rows.length - rowsShown)}
        </span>
      ) : null}
    </section>
  );
}
