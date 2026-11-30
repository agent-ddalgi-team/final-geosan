import { afterEach, describe, expect, it, vi } from 'vitest';
import { observeSalesMatrixLayout } from '../salesMatrixLayout';

function layoutWith({
  width = 1100,
  feedbackHeight = 980,
  matrixHeight = 240,
  state = 'ready',
} = {}) {
  const layout = document.createElement('div');
  layout.style.rowGap = '16px';
  layout.innerHTML = [
    '<div class="sales-analysis-data"></div>',
    '<div class="sales-analysis-feedback"><section data-feedback-state="' +
      state +
      '"></section></div>',
    '<div class="sales-analysis-industry"><table><thead><tr><th>공정</th><th>산업</th></tr></thead></table></div>',
  ].join('');
  const data = layout.querySelector<HTMLElement>('.sales-analysis-data')!;
  const feedback = layout.querySelector<HTMLElement>('.sales-analysis-feedback')!;
  const matrix = layout.querySelector<HTMLElement>('.sales-analysis-industry')!;
  Object.defineProperty(layout, 'clientWidth', { value: width });
  Object.defineProperty(data, 'offsetHeight', { value: 600 });
  Object.defineProperty(feedback, 'offsetHeight', { value: feedbackHeight });
  Object.defineProperty(data, 'offsetWidth', { value: 600 });
  vi.spyOn(data, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ width: 540, height: 540 }),
  );
  Object.defineProperty(matrix, 'offsetHeight', {
    get() {
      expect(matrix.style.width).toBe('600px');
      expect(matrix.dataset.measure).toBe('true');
      return matrixHeight;
    },
  });
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = observe;
      disconnect = disconnect;
    },
  );
  return { layout, matrix, observe, disconnect };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('공정·산업별 성과표 배치', () => {
  it('화면이 축소되어도 확대 전 높이와 너비를 사용해 표를 앞 카드 아래에 붙인다', () => {
    const { layout, matrix, observe, disconnect } = layoutWith();
    const cleanup = observeSalesMatrixLayout(layout);
    expect(layout.dataset.matrixPlacement).toBe('side');
    expect(layout.style.getPropertyValue('--sales-analysis-data-height')).toBe('600px');
    expect(matrix.style.width).toBe('');
    expect(matrix.dataset.measure).toBeUndefined();
    expect(observe).toHaveBeenCalledTimes(2);
    cleanup?.();
    expect(disconnect).toHaveBeenCalledOnce();
  });

  it.each([{ feedbackHeight: 700 }, { matrixHeight: 400 }, { state: 'empty' }, { width: 620 }])(
    '표가 들어가지 않거나 비교 열이 없으면 전체 너비를 쓴다 (%o)',
    (options) => {
      const { layout } = layoutWith(options);
      observeSalesMatrixLayout(layout)?.();
      expect(layout.dataset.matrixPlacement).toBe('wide');
    },
  );
});
