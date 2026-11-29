// 관심 기업 줄의 작은 영업 단계 칸(#1010, PM이 고른 캔버스 시안 "4-수정안 3" 2026-11-29).
// 기업 상세 위쪽 영업 단계 그림(SalesProgressBar)의 큰 단계 4칸(미접촉 · 접촉 · 견적·샘플 · 성사)을 작게 줄인 것이다.
// 지금 칸 = 강조 바탕 + 흰 글자, 지나온 칸 = 강조 연한 바탕 + 강조 글자, 아직 = 중립. 색은 상세 그림과 같은 progressTheme.
// 보류 · 거절은 네 칸 밖의 단계라 네 칸을 모두 중립으로 두고 끝에 주의색 꼬리표("보류"·"거절")를 붙인다.
// 색으로만 알리지 않는다: 묶음 전체에 "영업 단계 접촉(4단계 중 2단계)" 같은 글을 붙이고, 지금 칸에는 aria-current를 단다.
// 읽기만 하는 부품이라 단추가 없다.
import type { OutcomeStatus } from '../../api/types';
import { listTable, outcomeStatusLabels } from '../../labels/ko';
import { neutralChip, progressTheme, radius, typography, warn } from '../../theme/tokens';

/** 네 칸의 순서. 보류 · 거절은 여기 없다. */
export const MINI_STAGE_ORDER: OutcomeStatus[] = [
  'NOT_EXECUTED',
  'IN_PROGRESS',
  'SAMPLE_OR_REGISTRATION_APPROVED',
  'WON',
];

export interface MiniStageStepsProps {
  /** 영업 단계 기록의 큰 단계. 기록이 없으면 null(= 미접촉). */
  status: OutcomeStatus | null;
}

export default function MiniStageSteps({ status }: MiniStageStepsProps) {
  const now = status ?? 'NOT_EXECUTED';
  const current = MINI_STAGE_ORDER.indexOf(now);
  const outside = current < 0;
  const label = outside
    ? listTable.stageStepsOutside(outcomeStatusLabels[now])
    : listTable.stageStepsAria(outcomeStatusLabels[now], current + 1, MINI_STAGE_ORDER.length);
  return (
    <div
      role="group"
      aria-label={label}
      data-testid="card-stage-steps"
      data-stage={now}
      // 별 단추(36) 높이 가운데에 맞춘다(점수 줄은 위 맞춤이다).
      style={{ display: 'flex', gap: 3, alignItems: 'center', minWidth: 0, alignSelf: 'center' }}
    >
      {MINI_STAGE_ORDER.map((code, index) => {
        const state = outside
          ? 'todo'
          : index === current
            ? 'current'
            : index < current
              ? 'done'
              : 'todo';
        const look =
          state === 'current'
            ? { background: progressTheme.current, color: progressTheme.currentFg, fontWeight: 600 }
            : state === 'done'
              ? { background: progressTheme.done, color: progressTheme.doneFg }
              : { background: neutralChip.bg, color: neutralChip.text };
        return (
          <span
            key={code}
            data-step={code}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
            style={{
              ...look,
              // 글자보다 좁아지지 않게 하고(잘리지 않게), 남는 폭은 칸마다 나눈다.
              flex: '1 0 auto',
              textAlign: 'center',
              padding: '4px 5px',
              borderRadius: radius.controlSm,
              fontSize: typography.fontSizeSecondary - 2,
              lineHeight: '16px',
              whiteSpace: 'nowrap',
            }}
          >
            {outcomeStatusLabels[code]}
          </span>
        );
      })}
      {outside ? (
        <span
          data-testid="card-stage-end"
          style={{
            padding: '2px 7px',
            borderRadius: radius.controlSm,
            border: `1px solid ${warn.border}`,
            background: warn.bg,
            color: warn.text,
            fontSize: typography.fontSizeSecondary - 1,
            lineHeight: '16px',
            whiteSpace: 'nowrap',
          }}
        >
          {outcomeStatusLabels[now]}
        </span>
      ) : null}
    </div>
  );
}
