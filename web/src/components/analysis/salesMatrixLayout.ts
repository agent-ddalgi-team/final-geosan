export function observeSalesMatrixLayout(layout: HTMLElement) {
  const data = layout.querySelector<HTMLElement>('.sales-analysis-data');
  const feedback = layout.querySelector<HTMLElement>('.sales-analysis-feedback');
  const matrix = layout.querySelector<HTMLElement>('.sales-analysis-industry');
  if (!data || !feedback || !matrix || typeof ResizeObserver === 'undefined') return;

  const update = () => {
    const wideEnough = layout.clientWidth >= 780;
    const feedbackReady = feedback.querySelector('[data-feedback-state="ready"]');
    // 글자 크기 설정은 화면을 확대·축소한다. 배치 길이에는 확대 전 CSS 픽셀을 쓴다.
    const width = data.offsetWidth;
    const dataHeight = data.offsetHeight;
    const industries = matrix.querySelectorAll('thead th').length - 1;
    const gap = Number.parseFloat(getComputedStyle(layout).rowGap) || 0;
    const room = feedback.offsetHeight - dataHeight - gap;

    if (
      !wideEnough ||
      !feedbackReady ||
      industries < 1 ||
      width < 132 + industries * 62 ||
      room <= 0
    ) {
      layout.dataset.matrixPlacement = 'wide';
      return;
    }

    const previousWidth = matrix.style.width;
    matrix.style.width = width + 'px';
    matrix.dataset.measure = 'true';
    const fits = matrix.offsetHeight <= room + 1;
    delete matrix.dataset.measure;
    matrix.style.width = previousWidth;
    if (fits) {
      layout.style.setProperty('--sales-analysis-data-height', dataHeight + 'px');
    }
    layout.dataset.matrixPlacement = fits ? 'side' : 'wide';
  };

  const observer = new ResizeObserver(update);
  observer.observe(data);
  observer.observe(feedback);
  update();
  return () => observer.disconnect();
}
