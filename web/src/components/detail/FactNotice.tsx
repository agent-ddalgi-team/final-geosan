// 알아낸 것 저장이 실패했을 때 그 자리에 보이는 한 줄(#997). 조용히 넘기지 않는다.
// 그 사이 답이 바뀌었으면(409) "그 사이 답이 바뀌었습니다" + [다시 읽기](상세를 다시 읽는다), 그 밖에는 서버가 준 이유.
// 보기 전용 · 담당자 미선택이면 단추를 누를 수 없고 "먼저 담당자를 고르세요"를 보인다.
import { Button } from 'antd';
import { learnedFactTexts as texts } from '../../labels/ko';
import { colors, typography } from '../../theme/tokens';
import type { FactSaveError } from './factRows';

export function FactErrorLine({
  error,
  onReload,
  testId = 'fact-save-error',
}: {
  error: FactSaveError | null;
  onReload?: () => void;
  testId?: string;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      data-testid={testId}
      data-stale={error.stale ? 'true' : undefined}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        color: colors.error,
        fontSize: typography.fontSizeSecondary,
      }}
    >
      <span>
        {error.text}
        {error.stale && onReload ? ` ${texts.staleHint}` : ''}
      </span>
      {error.stale && onReload ? (
        <Button size="small" onClick={onReload} data-testid="fact-reload">
          {texts.reload}
        </Button>
      ) : null}
    </div>
  );
}

/** 보기 전용 · 담당자 미선택일 때의 안내. 누를 수 있으면 아무것도 그리지 않는다. */
export function PickStaffHint({ show, testId }: { show: boolean; testId: string }) {
  if (!show) return null;
  return (
    <span
      data-testid={testId}
      style={{ color: colors.textSecondary, fontSize: typography.fontSizeSecondary }}
    >
      {texts.pickStaffFirst}
    </span>
  );
}
