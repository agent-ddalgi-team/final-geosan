// 영업 분석(#608, PM 결정 2026-11-12: 대시보드와 따로 둔 화면). 영업 기록만으로 서버가 계산한 공정별·회사별 표를 보인다.
// 읽기 전용이라 보기 전용 담당자도 본다. 영업 기록에서 나온 내부 참고 화면이라 엑셀·AI로 내보내는 단추를 두지 않는다.
// 가상 묶음이면 응답 meta를 띠에 알려 "가상" 표시가 보인다.
// 맨 위 "관심 기업 분포"(#679, PM 결정 2026-11-13)는 대시보드에서 옮겨 온 공정별·산업군별 막대다.
// #760(PM 2026-11-15): 오른쪽 위 기간 선택("2026년 9월 1일 ~ 11월 15일")으로 고른 기간 안 접촉만 센다. 기간은
// 주소(?from=&to=)에 남아 새로 고쳐도 그대로다.
// #801(PM 지시 2026-11-16): 겹치는 숫자 칸 대신 네 그림(깔때기·거절 이유·공정 × 산업·회사별 타임라인)을 맨 위에 두고,
// 표와 관심 기업 분포는 [표로 보기]에 접어 둔다(기본 닫힘). 지금 상태 숫자(진행 중·보류)는 대시보드 몫이다.
// #918(팀 의견 11/25): 맨 위 탭 [분석] | [지난 분석]. 지난 분석은 받을 때마다 저장된 AI 분석을 다시 본다.
// #972(PM 결정 2026-11-27): 새 시안대로 숫자 카드 4칸(접촉 · 진행 중 · 성사 · 거절)을 그림 위에 다시 둔다.
// 배치도 시안을 따른다: 탭(선택 단추 모양)·기간 → 담당자 선호 제안 → 숫자 카드 → [월별 추세 | 어디서 빠지나] →
// [거절 이유 | 어느 조합] → 회사별 점 줄 → [AI 분석 피드백 | 기록에서 배우기] → [표로 보기]. 내용·동작은 그대로다.
// #974(PM 11/28): 머리 오른쪽 [AI 분석 받기 ↓]. 아래 AI 분석 피드백 카드로 내려가기만 한다(돈이 드는 분석은
// 카드 안 단추를 눌러야 시작한다). 카드가 그려진 때([분석] 탭이고 분석표가 있을 때)만 보인다.
// #985(PM 결정 2026-11-29): 그림 묶음 아래 · 기록에서 배우기 위에 "상대 반응 — 거산의 강점 · 약점" 카드.
// 같은 기간으로 따로 읽고(GET /sales-analysis/reactions), 못 읽어도 그 카드 안에만 안내가 뜨고 다른 표는 그대로다.
// #1025(PM 결정 2026-11-30): 숫자 카드 바로 아래 · 그림 위에 "영업기회 · 예상 매출" 카드. 새 영업기회 건수와 담당자가
// 기업 상세에 적은 예상 거래 금액의 단계별 합계 · 성사율 · 기대 매출 · 기대 이익(GET /deal-numbers). 기간은 새 영업기회에만 쓰인다.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getDashboard } from '../api/dashboard';
import type { DashboardBreakdown } from '../api/dashboardTypes';
import { getSalesAnalysis } from '../api/salesAnalysis';
import type { AnalysisPeriod, SalesAnalysis } from '../api/salesAnalysis';
import type { Meta } from '../api/types';
import AnalysisCharts, {
  LostReasonChart,
  ProcessIndustryGrid,
  gridIndustries,
} from '../components/analysis/AnalysisCharts';
import AnalysisFeedbackCard, {
  ANALYSIS_FEEDBACK_ID,
} from '../components/analysis/AnalysisFeedbackCard';
import { MonthlyTrendChart } from '../components/analysis/MonthlyTrend';
import PreferencePanel from '../components/analysis/PreferencePanel';
import PastAnalyses from '../components/analysis/PastAnalyses';
import ReactionAnalysis from '../components/analysis/ReactionAnalysis';
import SalesPatterns from '../components/analysis/SalesPatterns';
import CompanyAnalysisTable from '../components/analysis/CompanyAnalysisTable';
import DealNumbersCard from '../components/analysis/DealNumbersCard';
import InterestBreakdown from '../components/analysis/InterestBreakdown';
import ProcessAnalysisTable from '../components/analysis/ProcessAnalysisTable';
import PeriodPicker from '../components/analysis/PeriodPicker';
import StepAnalysisTable from '../components/analysis/StepAnalysisTable';
import { proposalHitText } from '../components/analysis/analysisText';
import FiveStates from '../components/common/FiveStates';
import { useFrame } from '../components/frame/FrameContext';
import {
  analysisCharts,
  analysisFeedbackTexts,
  pastAnalysisTexts,
  salesAnalysisTexts as texts,
} from '../labels/ko';
import { accent, choiceChip, colors, radius, spacing, typography } from '../theme/tokens';
import { formatMonthDayTime } from '../utils/time';

interface Result {
  /** 어떤 요청의 결과인지(다시 시도 횟수). */
  key: number;
  /** 어떤 기간의 결과인지("from~to"). */
  period: string;
  data?: SalesAnalysis;
  meta?: Meta;
  error?: unknown;
}

const sectionStyle = {
  display: 'grid',
  gap: 12,
  background: colors.bgContainer,
  border: `1px solid ${colors.borderSecondary}`,
  borderRadius: radius.card,
  padding: spacing.cardPadding,
} as const;
const titleStyle = { fontSize: typography.fontSizeCardTitle, margin: 0 } as const;
const toggleStyle = {
  cursor: 'pointer',
  fontSize: typography.fontSizeCardTitle,
  fontWeight: 600,
} as const;
const secondary = {
  margin: 0,
  color: colors.textSecondary,
  fontSize: typography.fontSizeSecondary,
} as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default function SalesAnalysisPage() {
  const [claimsSlot, setClaimsSlot] = useState<HTMLDivElement | null>(null);
  const { setBannerMeta } = useFrame();
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  // 기간은 주소에 둔다. 모양이 틀린 값은 버린다(서버에 보내지 않는다).
  const [params, setParams] = useSearchParams();
  const rawFrom = params.get('from');
  const rawTo = params.get('to');
  const period = useMemo<AnalysisPeriod>(
    () => ({
      from: rawFrom && DAY.test(rawFrom) ? rawFrom : null,
      to: rawTo && DAY.test(rawTo) ? rawTo : null,
    }),
    [rawFrom, rawTo],
  );
  const periodKey = `${period.from ?? ''}~${period.to ?? ''}`;
  const tab = params.get('tab') === 'past' ? 'past' : 'now';
  const changeTab = (key: string) => {
    const nextParams = new URLSearchParams(params);
    if (key === 'past') nextParams.set('tab', 'past');
    else nextParams.delete('tab');
    setParams(nextParams, { replace: true });
  };
  const changePeriod = (next: AnalysisPeriod) => {
    const nextParams = new URLSearchParams(params);
    for (const key of ['from', 'to'] as const) {
      if (next[key]) nextParams.set(key, next[key] as string);
      else nextParams.delete(key);
    }
    setParams(nextParams, { replace: true });
  };

  useEffect(() => {
    const controller = new AbortController();
    getSalesAnalysis(controller.signal, period)
      .then((envelope) => {
        if (controller.signal.aborted) return;
        setResult({ key: reload, period: periodKey, data: envelope.data, meta: envelope.meta });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key: reload, period: periodKey, error });
      });
    return () => controller.abort();
    // periodKey가 period를 대신한다(같은 기간이면 다시 부르지 않는다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, periodKey]);

  const current = result?.key === reload && result.period === periodKey ? result : null;
  const meta = current?.meta ?? null;

  useEffect(() => {
    if (!meta) return undefined;
    setBannerMeta(meta);
    return () => setBannerMeta(null);
  }, [meta, setBannerMeta]);

  // "관심 기업 분포" 막대(#679): 새 경로 없이 대시보드 집계를 한 번 더 읽어 막대 값만 쓴다.
  // 담당자 키는 보내지 않는다(최근 내 기록은 쓰지 않는다). 못 읽어도 아래 표는 그대로 보인다.
  const [breakdown, setBreakdown] = useState<{
    key: number;
    value?: DashboardBreakdown | null;
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getDashboard(controller.signal)
      .then((envelope) => {
        if (controller.signal.aborted) return;
        setBreakdown({ key: reload, value: envelope.data.breakdown ?? null });
      })
      .catch(() => {
        if (!controller.signal.aborted) setBreakdown({ key: reload, failed: true });
      });
    return () => controller.abort();
  }, [reload]);
  const currentBreakdown = breakdown?.key === reload ? breakdown : null;

  const retry = useCallback(() => setReload((n) => n + 1), []);
  // #974: AI 분석 피드백 카드로 화면을 옮기고, 키보드 사용자를 위해 초점도 옮긴다. 분석을 부르지 않는다.
  const goToFeedback = useCallback(() => {
    const target = document.getElementById(ANALYSIS_FEEDBACK_ID);
    if (!target) return;
    target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  }, []);

  const data = current?.data;
  // "관심 기업 분포"(#679)는 기간과 상관없는 막대라 그래프 아래로 내렸다(#760, 숫자 칸·그래프를 맨 위에).
  const breakdownSection = (
    <InterestBreakdown
      breakdown={currentBreakdown?.value}
      failed={currentBreakdown?.failed === true}
    />
  );
  let state: 'loading' | 'error' | 'empty' | 'ready' = 'ready';
  if (!current) state = 'loading';
  else if (current.error) state = 'error';
  else if (!data || data.companies.length === 0) state = 'empty';

  // 기간 모드면 서버가 실제로 쓴 양끝으로 기준 줄을 쓴다(옛 서버면 기간 칸이 없어 전처럼).
  const periodMode = Boolean(data && (data.basis.from || data.basis.to));
  const usedRange = data
    ? analysisCharts.periodRange(data.basis.from ?? null, data.basis.to ?? null)
    : '';

  // AI 제안 적중(#678): 담당자가 공정을 확정한 회사가 없으면 줄을 숨긴다.
  const hitText = data ? proposalHitText(data.aiProposalHit.process) : null;
  const processNames: Record<string, string> = {};
  for (const row of data?.byProcess ?? []) {
    if (row.processCode) processNames[row.processCode] = row.processName;
  }

  const nowView = (
    <div style={{ display: 'grid', gap: spacing.cardGap }}>
      <p data-testid="analysis-internal-note" style={secondary}>
        {texts.badge} · {texts.intro}
      </p>
      <FiveStates
        data-testid="analysis"
        state={state}
        errorTitle={texts.loadError}
        error={current?.error}
        onRetry={retry}
        emptyText={texts.empty}
        emptyAction={
          <Link to="/opportunities" data-testid="analysis-empty-link">
            {texts.emptyAction}
          </Link>
        }
      >
        {data ? (
          <div style={{ display: 'grid', gap: spacing.cardGap }}>
            <DealNumbersCard period={period} reloadKey={reload} />
            <div className="sales-analysis-width">
              <div
                className="sales-analysis-comparison"
                style={{ gap: spacing.cardGap }}
                data-testid="analysis-comparison-layout"
              >
                <section
                  className="sales-analysis-data"
                  data-testid="analysis-data-column"
                  aria-label="영업 데이터 분석"
                >
                  {data.monthly?.length ? (
                    <section
                      aria-labelledby="analysis-contact-trend-title"
                      data-testid="analysis-contact-trend"
                      style={{ ...sectionStyle, padding: '16px 20px', gap: 10 }}
                    >
                      <h3 id="analysis-contact-trend-title" style={titleStyle}>
                        {analysisCharts.activityTrendTitle}
                      </h3>
                      <MonthlyTrendChart rows={data.monthly} height={190} showOutcomes />
                    </section>
                  ) : null}
                  <div className="sales-analysis-outcomes" data-testid="analysis-outcome-charts">
                    <div className="sales-analysis-stage">
                      <AnalysisCharts data={data} />
                    </div>
                    <div className="sales-analysis-lost">
                      <LostReasonChart total={data.total} />
                    </div>
                  </div>
                </section>
                {/* #1057: 성과 표는 접어 두고 제목 줄(공정 · 산업 수)만 보인다. 누르면 그 자리에서 펼친다. */}
                <details className="sales-analysis-industry" data-testid="analysis-industry-fold">
                  <summary data-testid="analysis-industry-toggle" style={toggleStyle}>
                    {analysisCharts.gridFold(
                      data.byProcess.length,
                      gridIndustries(data.byProcess).length,
                    )}
                  </summary>
                  <div style={{ marginTop: 12 }}>
                    <ProcessIndustryGrid
                      rows={data.byProcess}
                      minSample={data.basis.minSampleForRatio}
                    />
                  </div>
                </details>
                <div className="sales-analysis-reaction" data-testid="analysis-reaction-row">
                  <ReactionAnalysis period={period} reloadKey={reload} claimsTarget={claimsSlot} />
                </div>
                {/* #1057: 카드가 위(제목 · 할 일) · 아래(거절 · 성과 요인) 두 칸을 차지하게 감싼 줄은 자리를 차지하지 않는다. */}
                <div
                  className="sales-analysis-feedback-slot"
                  data-testid="analysis-feedback-column"
                >
                  <AnalysisFeedbackCard period={period} reloadKey={reload} />
                </div>
              </div>
            </div>

            <details data-testid="analysis-reference">
              <summary data-testid="analysis-reference-title" style={toggleStyle}>
                참고 자료 보기
              </summary>
              <div style={{ display: 'grid', gap: spacing.cardGap, marginTop: 16 }}>
                <div style={{ display: 'grid', gap: 4 }}>
                  <p data-testid="analysis-basis" style={secondary}>
                    {periodMode
                      ? analysisCharts.basisPeriod(
                          formatMonthDayTime(data.asOf),
                          usedRange,
                          data.basis.companyCount,
                        )
                      : texts.basis(
                          formatMonthDayTime(data.asOf),
                          data.basis.companyCount,
                          data.basis.closedWindowDays,
                        )}
                    {data.basis.olderClosedExcluded > 0
                      ? ` · ${
                          periodMode
                            ? analysisCharts.olderExcludedPeriod(data.basis.olderClosedExcluded)
                            : texts.olderExcluded(data.basis.olderClosedExcluded)
                        }`
                      : ''}
                  </p>
                  {periodMode ? (
                    <p data-testid="analysis-period-rule" style={secondary}>
                      {analysisCharts.periodRule}
                    </p>
                  ) : null}
                  <p data-testid="analysis-count-rule" style={secondary}>
                    {texts.countRuleConfirmed(data.basis.minSampleForRatio)}
                  </p>
                  {hitText ? (
                    <p data-testid="analysis-proposal-hit" style={{ margin: 0 }}>
                      {hitText}
                    </p>
                  ) : null}
                </div>
                <PreferencePanel />
                <div ref={setClaimsSlot} style={{ display: 'contents' }} />
              </div>
            </details>
            <details data-testid="analysis-learning">
              <summary style={toggleStyle}>영업 기록 패턴</summary>
              <div style={{ marginTop: 16 }}>
                <SalesPatterns
                  period={period}
                  reloadKey={reload}
                  processNames={processNames}
                  total={data.total}
                />
              </div>
            </details>
            <details data-testid="analysis-tables" style={{ display: 'grid', marginTop: 16 }}>
              <summary data-testid="analysis-tables-toggle" style={toggleStyle}>
                {analysisCharts.tablesToggle}
              </summary>
              <div style={{ display: 'grid', gap: spacing.sectionGap, marginTop: 16 }}>
                {/* 관심 기업 분포(#679)는 기간과 상관없는 막대라 표 묶음 맨 위에 둔다. */}
                {breakdownSection}
                <h2
                  data-testid="analysis-tables-title"
                  style={{ ...titleStyle, marginBottom: -16 }}
                >
                  {analysisCharts.tablesTitle}
                </h2>
                <section aria-labelledby="analysis-process-title" style={sectionStyle}>
                  <h2 id="analysis-process-title" style={titleStyle}>
                    {texts.processTitle}
                  </h2>
                  <ProcessAnalysisTable rows={data.byProcess} total={data.total} />
                  <p data-testid="analysis-sum-note" style={secondary}>
                    {texts.sumNote}
                  </p>
                </section>
                {data.bySalesStep.length > 0 ? (
                  <section aria-labelledby="analysis-step-title" style={sectionStyle}>
                    <h2 id="analysis-step-title" style={titleStyle}>
                      {texts.stepTitle}
                    </h2>
                    <StepAnalysisTable rows={data.bySalesStep} />
                    <p data-testid="analysis-step-note" style={secondary}>
                      {texts.stepNote}
                    </p>
                  </section>
                ) : null}
                <section aria-labelledby="analysis-company-title" style={sectionStyle}>
                  <h2 id="analysis-company-title" style={titleStyle}>
                    {texts.companyTitle}
                  </h2>
                  <CompanyAnalysisTable rows={data.companies} processNames={processNames} />
                </section>
              </div>
            </details>
          </div>
        ) : null}
      </FiveStates>
      {/* 분석표가 아직 없거나 못 읽었어도 관심 기업 분포는 따로 보인다. */}
      {state === 'ready' ? null : (
        <>
          <PreferencePanel />
          {breakdownSection}
        </>
      )}
    </div>
  );

  // #918: [분석] | [지난 분석] 탭. 고른 탭은 주소(?tab=past)에 남아 새로 고쳐도 그대로다.
  // 탭 두 개뿐이라 무거운 탭 부품 대신 단추 두 개로 그린다(시험 환경에서 탭 부품이 그리기를 몇 배 느리게 함).
  // #972: 밑줄 탭 → 선택 단추 모양(고른 쪽 = 강조 연한 바탕 + 강조 테두리 + 강조 글자 굵게), 같은 줄 오른쪽에 기간.
  const tabs = [
    { key: 'now', label: pastAnalysisTexts.tabNow },
    { key: 'past', label: pastAnalysisTexts.tabPast },
  ] as const;
  return (
    <div style={{ display: 'grid', gap: spacing.cardGap }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div
          role="tablist"
          aria-label={pastAnalysisTexts.tabsLabel}
          data-testid="analysis-tabs"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
        >
          {tabs.map((item) => {
            const selected = tab === item.key;
            const chip = selected ? choiceChip.selected : choiceChip.idle;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                id={`analysis-tab-${item.key}`}
                aria-selected={selected}
                aria-controls="analysis-tab-panel"
                onClick={() => changeTab(item.key)}
                style={{
                  padding: '8px 16px',
                  border: `1px solid ${chip.border}`,
                  borderRadius: radius.controlSm,
                  background: chip.bg,
                  color: chip.fg,
                  fontWeight: selected ? choiceChip.selected.fontWeight : 400,
                  fontSize: typography.fontSize,
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        {/* 기간은 [분석] 탭에서만 쓴다(지난 분석은 받을 때의 기간이 줄마다 적혀 있다). */}
        {tab === 'now' ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <PeriodPicker value={period} onChange={changePeriod} />
            {state === 'ready' ? (
              <button
                type="button"
                onClick={goToFeedback}
                title={analysisFeedbackTexts.jumpHint}
                data-testid="analysis-feedback-jump"
                style={{
                  padding: '8px 16px',
                  border: `1px solid ${accent.bg}`,
                  borderRadius: radius.controlSm,
                  background: accent.bg,
                  color: accent.onBg,
                  fontWeight: 500,
                  fontSize: typography.fontSize,
                  fontFamily: 'inherit',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {analysisFeedbackTexts.jump}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div role="tabpanel" id="analysis-tab-panel" aria-labelledby={`analysis-tab-${tab}`}>
        {tab === 'past' ? <PastAnalyses /> : nowView}
      </div>
    </div>
  );
}
