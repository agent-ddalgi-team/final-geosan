// 영업 분석 [AI 분석 요청](#1051): 서버가 AI 답을 120초까지 기다리므로 화면이 그 전에 끊지 않는다.
// fetch는 가짜로 바꾼 확인이며 실제 서버 연결 확인이 아니다.
import { SALES_FEEDBACK_TIMEOUT_MS, requestSalesFeedback } from '../salesAnalysis';

describe('requestSalesFeedback (기다리는 시간)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_USE_FIXTURES', '0');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('서버가 115초 뒤에 답해도 중간에 끊지 않는다', async () => {
    vi.useFakeTimers();
    let aborted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              aborted = true;
              reject(new Error('aborted'));
            });
            setTimeout(
              () =>
                resolve(
                  new Response(
                    JSON.stringify({ data: { feedback: null, reused: false }, meta: {} }),
                    {
                      status: 200,
                    },
                  ),
                ),
              115_000,
            );
          }),
      ),
    );
    const pending = requestSalesFeedback(null, true, 'park-lee');
    await vi.advanceTimersByTimeAsync(115_000);
    await expect(pending).resolves.toBeTruthy();
    expect(aborted).toBe(false);
    expect(SALES_FEEDBACK_TIMEOUT_MS).toBeGreaterThan(120_000);
  });

  it('서버 한도(120초)에 여유를 더한 시간이 지나면 끊는다', async () => {
    vi.useFakeTimers();
    let aborted = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              aborted = true;
              reject(new DOMException('aborted', 'AbortError'));
            });
          }),
      ),
    );
    const pending = requestSalesFeedback(null, true, 'park-lee').catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(SALES_FEEDBACK_TIMEOUT_MS + 1_000);
    await pending;
    expect(aborted).toBe(true);
  });
});
