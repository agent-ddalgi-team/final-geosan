// 상세 "한눈에" 핵심 줄(#996, PM 결정 2026-11-29): 어떤 회사 · 맞는 점 · 특징 · 확인할 점.
// 지금 저장된 값(한 줄 소개, 점수 항목의 쉬운 요약, 확정 공정·소재, 회사 특징)에서 프로그램이 골라 붙인다.
// AI를 부르지 않고 새 응답 칸도 쓰지 않는다.
// 확인 질문(검토사항의 질문 줄)은 여기에 넣지 않는다: 오른쪽 영업 코치 "확인사항"에 같은 글이 있어
// 한눈에와 나란히 두 번 보이기 때문이다(PM 결정 2026-11-29). 검토사항은 공정이 확정인지 AI 제안인지 가르는 데만 쓴다.
// 줄 수는 고정이 아니다(PM 추가 지시 2026-11-29): 갈래마다 저장된 값이 여러 개면 그만큼 줄을 만들고,
// 값이 없는 갈래는 만들지 않는다(지어내지 않는다). 근거가 거의 없는 회사는 "어떤 회사" 한 줄만 나온다.
// 화면은 갈래 배열을 받아 그대로 그린다(갈래마다 앞 `GLANCE_LINES_SHOWN`줄 + "더 보기 n줄"). 새 갈래는 배열에 더하면 된다.
// 근거 문장이 길면 첫 문장만 쓰고, 그 문장이 나온 "왜 이 회사인가" 줄을 target으로 돌려줘 화면이 "○○ 근거 ↓"로 잇는다.
// #997(PM 결정 2026-11-29): "맞는 점" 다음에 갈래 "통화로 알아낸 것"을 더했다. 담당자가 "올리기"로 확인한 것만 들어간다:
// 통화 · 메일 · 대면에서 고른 답("지금 도금 방식 외주 줌", 고쳤으면 고친 값)과 메모에서 뽑아 올린 글. 줄 끝 "기록 ↓" · "메모 ↓"는
// 오른쪽 "기록" 칸의 그 줄로 간다(record). 결정 전 · 올리지 않은 것은 넣지 않는다. "확인할 점"은 그대로다:
// 확인 질문은 원래 여기에 없고(영업 코치 "확인사항"에만), "확인 전: 공정 · 소재 …" 낱말과 근거 줄은 통화 답과 무관하다.
import type {
  DetailHeader,
  EvidenceView,
  LearnedFactView,
  MemoFactView,
  ProcessLinkView,
  RequirementCheckView,
  ReviewItem,
  ScoreItemView,
} from '../../api/types';
import {
  cardRows,
  companyGlance,
  companySummary,
  detailCompose,
  detailReport,
  itemShortLabels,
  labelFor,
  learnedFactTexts,
  materialLabels,
} from '../../labels/ko';
import { detailCheckWordsOf, processStateOf } from './glanceState';
import { factName, heardOnOf, memoOnOf, memoSourceOf, recordOf } from './factRows';
import type { RecordTarget } from './factRows';
import { reasonLinesOf } from './WhyThisCompany';

const texts = detailCompose.glance;

/** 거산과 맞는지를 보는 항목. 앞에 있을수록 "맞는 점" · "확인할 점"에 먼저 쓴다. */
export const FIT_ITEM_CODES = ['NEW_MATERIAL', 'NEW_PRODUCT', 'NEW_PERF', 'NEW_RECORD'] as const;
/** 시점 신호 항목(증설 · 수주 · 구매·외주 의향 · 관심). "특징" 줄에 쓴다. */
export const SIGNAL_ITEM_CODES = ['SIG_EXPAND', 'SIG_ORDER', 'SIG_BID', 'SIG_HIRE'] as const;
export interface GlanceKeyTarget {
  /** 점수 항목 코드. "왜 이 회사인가"의 그 줄을 가리킨다. */
  code: string;
  /** 줄 이름: "소재" · "증설" */
  label: string;
}

/** 갈래마다 처음부터 보이는 줄 수. 넘치면 "더 보기 n줄"로 편다(상세의 "앞 3개 + 펼치기" 관례와 같은 수). */
export const GLANCE_LINES_SHOWN = 3;

/** staff = 담당자가 확인한 것(연보라, #997). 색만으로 가르지 않게 이름표 글이 늘 함께 있다. */
export type GlanceTone = 'neutral' | 'good' | 'warn' | 'staff';

/** 줄 끝 "기록 ↓" · "메모 ↓": 오른쪽 "기록" 칸의 그 줄. */
export interface GlanceRecordLink extends RecordTarget {
  /** "기록" · "메모" */
  label: string;
}

/** 핵심 줄 하나. */
export interface GlanceLine {
  text: string;
  /** 글 바로 뒤에 굵게 붙는 값(예: 이름 "지금 도금 방식" 뒤의 "외주 줌"). */
  strong?: string;
  /** 이 줄의 출처인 활동 이력 줄. 있으면 줄 끝에 "기록 ↓" · "메모 ↓"를 그린다. */
  record?: GlanceRecordLink;
  /** 이 줄의 근거가 있는 "왜 이 회사인가" 줄. 없으면 링크를 그리지 않는다. */
  target?: GlanceKeyTarget;
  /** 글 뒤 꼬리표(예: "AI 제안"). AI가 조사해 저장한 값을 그대로 보일 때 붙인다. */
  tag?: string;
  /** 글 뒤 흐린 덧말(예: "(공장 자료 기준)"). */
  note?: string;
  /** 값이 없다는 뜻의 흐린 글("아직 조사 전"). */
  muted?: boolean;
  /** 이 줄에 붙일 시험 표시(전부터 쓰던 이름을 잇는다). */
  testId?: string;
}

/** 갈래 하나(이름표 + 줄들). 줄이 없는 갈래는 만들지 않는다. */
export interface GlanceGroup {
  key: string;
  /** 이름표: "어떤 회사" · "맞는 점" · "통화로 알아낸 것" · "특징" · "확인할 점" */
  label: string;
  tone: GlanceTone;
  lines: GlanceLine[];
  /** 갈래 상자의 시험 표시. */
  testId: string;
  /** 줄 목록의 시험 표시(있을 때만). */
  listTestId?: string;
}

/** 문장 끝 괄호(출처 이름)를 뗀다: "… 맞습니다. (홈페이지 제품)" → "… 맞습니다." */
function dropTrailingParen(text: string): string {
  return text.replace(/\s*\([^()]*\)\s*$/, '').trim();
}

/**
 * 첫 문장만. 마침표·물음표·느낌표 뒤가 빈칸이거나 글 끝일 때만 문장 끝으로 본다
 * ("ISO898 8.8~12.9"의 소수점에서는 끊지 않는다). 문장 부호가 없으면 끝 괄호만 떼고 그대로 쓴다.
 */
export function firstSentenceOf(text: string): string {
  const trimmed = text.trim();
  const found = /^([\s\S]*?[.!?])(?=\s|$)/.exec(trimmed);
  return dropTrailingParen(found ? found[1] : trimmed);
}

/** 사람이 확인했고 점수도 얻은 항목만 "맞는 점"이다. 추정·미확보·가점 없음은 "확인할 점" 쪽이다. */
function isSecured(item: ScoreItemView | undefined): boolean {
  return item?.state === 'CONFIRMED' && (item.score ?? 0) > 0;
}

export interface GlanceKeysInput {
  header: DetailHeader;
  processLinks: ProcessLinkView[];
  evidence: EvidenceView[];
  reviewItems?: ReviewItem[];
  requirements?: RequirementCheckView[];
  scoreItems?: ScoreItemView[];
  /** #997 통화로 알아낸 것(상세 records.learnedFacts). 올린(SHOWN) 줄만 쓴다. */
  learnedFacts?: readonly LearnedFactView[];
  /** #997 메모에서 뽑아 올린 글(상세 records.memoFacts — 지금 올라 있는 것만 온다). */
  memoFacts?: readonly MemoFactView[];
}

/**
 * "통화로 알아낸 것" 갈래의 줄: 올린 답마다 "이름 **값**"(고쳤으면 고친 값) + 올린 메모 글마다 글 그대로.
 * 줄 뒤 덧말은 "담당자 확인 · 11/7 통화"(고친 줄은 "담당자가 고침 · …")이고 줄 끝 링크는 그 기록으로 간다.
 */
export function learnedGlanceLines(
  learnedFacts: readonly LearnedFactView[] = [],
  memoFacts: readonly MemoFactView[] = [],
): GlanceLine[] {
  return [
    ...learnedFacts
      .filter((fact) => fact.decision === 'SHOWN')
      .map((fact): GlanceLine => ({
        text: factName(fact),
        strong: fact.answer,
        note: learnedFactTexts.source([
          fact.corrected ? learnedFactTexts.corrected : learnedFactTexts.confirmed,
          heardOnOf(fact),
        ]),
        record: { ...recordOf(fact), label: learnedFactTexts.recordLink },
      })),
    ...memoFacts.map((fact): GlanceLine => ({
      text: fact.text,
      note: learnedFactTexts.source([
        fact.edited ? learnedFactTexts.corrected : learnedFactTexts.confirmed,
        memoOnOf(fact),
      ]),
      record: { ...memoSourceOf(fact), label: learnedFactTexts.memoLink },
    })),
  ];
}

/**
 * "한눈에"에 그릴 갈래 배열(화면에 나오는 순서). "어떤 회사"는 늘 한 줄이 있고(값이 없으면 "아직 조사 전"),
 * 맞는 점 · 통화로 알아낸 것 · 특징 · 확인할 점은 줄이 하나라도 있을 때만 들어간다.
 */
export function glanceGroupsOf({
  header,
  processLinks,
  evidence,
  reviewItems = [],
  requirements = [],
  scoreItems,
  learnedFacts = [],
  memoFacts = [],
}: GlanceKeysInput): GlanceGroup[] {
  // "왜 이 회사인가"에 실제로 보이는 줄만 쓴다(링크가 갈 곳이 있어야 한다).
  const shown = new Set(reasonLinesOf(scoreItems, evidence).map((row) => row.key));
  const byCode = new Map((scoreItems ?? []).map((item) => [item.itemCode, item]));
  const sentenceOf = (code: string) => firstSentenceOf(byCode.get(code)?.summary ?? '');
  const targetOf = (code: string): GlanceKeyTarget => ({
    code,
    label: itemShortLabels[code] ?? byCode.get(code)?.label ?? code,
  });
  const usable = (code: string) => shown.has(code) && sentenceOf(code) !== '';
  const lineOf = (code: string): GlanceLine => ({ text: sentenceOf(code), target: targetOf(code) });
  const isAi = header.researchSource === 'AI';

  // ── 어떤 회사: 조사한 한 줄 소개 → 공장 자료의 생산품 → "아직 조사 전".
  const summary = header.summaryLine?.trim() || null;
  const item = header.opportunityItem?.trim() || null;
  const companyLine: GlanceLine = summary
    ? {
        text: summary,
        tag: isAi ? companySummary.aiSuggestion : undefined,
        testId: 'company-summary-line',
      }
    : item
      ? {
          text: companyGlance.produces(item),
          note: `(${companyGlance.factoryBasis})`,
          testId: 'glance-factory-intro',
        }
      : { text: detailReport.glance.notResearched, muted: true, testId: 'glance-not-researched' };

  // ── 맞는 점: 확인되고 점수를 얻은 근거 줄마다 첫 문장 한 줄. 근거 문장이 없으면 확정 공정·소재로 한 줄.
  const { confirmed } = processStateOf(header, processLinks, reviewItems);
  const firstProcess = confirmed[0] ?? null;
  const materialLink = confirmed.find((row) => row.appliedMaterial) ?? null;
  const materialPass = materialLink?.result === 'PASS';
  const fitLines: GlanceLine[] = FIT_ITEM_CODES.filter(
    (code) => usable(code) && isSecured(byCode.get(code)),
  ).map(lineOf);
  if (fitLines.length === 0 && firstProcess) {
    fitLines.push({
      text: [
        texts.fitProcess(firstProcess.processName || firstProcess.processCode),
        ...(materialPass && materialLink?.appliedMaterial
          ? [texts.fitMaterial(labelFor(materialLabels, materialLink.appliedMaterial))]
          : []),
      ].join(' · '),
    });
  }

  // ── 특징: 저장된 회사 특징마다 한 줄 + 시점 신호(증설 · 수주 · 구매·외주 의향 · 관심) 근거 줄마다 첫 문장 한 줄.
  const highlights = (header.highlights ?? []).map((text) => text.trim()).filter((text) => text);
  const featureLines: GlanceLine[] = [
    ...highlights.map((text): GlanceLine => ({
      text,
      tag: isAi ? companySummary.aiSuggestion : undefined,
    })),
    ...SIGNAL_ITEM_CODES.filter((code) => usable(code)).map(lineOf),
  ];

  // ── 확인할 점: 아직 확인 전인 것(공정 · 소재 · 근거 부족 · 요구 이름) 한 줄
  //    + 확보 못 한(추정 · 미확보 · 가점 없음) 근거 줄마다 한 줄. 여기까지만이다.
  //    확인 질문은 넣지 않는다(영업 코치 "확인사항"에만 있다).
  const words = detailCheckWordsOf(header, processLinks, reviewItems, requirements);
  const wordList: string[] = [];
  if (words.process) wordList.push(cardRows.checkWords.process);
  if (words.material) wordList.push(cardRows.checkWords.material);
  if (words.evidence) wordList.push(cardRows.checkWords.evidence);
  const checkLines: GlanceLine[] = [];
  if (wordList.length > 0 || words.names.length > 0) {
    checkLines.push({
      text: texts.checkWords(detailReport.glance.checkWords(wordList, words.names)),
    });
  }
  checkLines.push(
    ...FIT_ITEM_CODES.filter((code) => usable(code) && !isSecured(byCode.get(code))).map(lineOf),
  );

  const groups: GlanceGroup[] = [
    {
      key: 'company',
      label: detailReport.glance.company,
      tone: 'neutral',
      lines: [companyLine],
      testId: 'glance-company',
    },
    { key: 'fit', label: texts.fit, tone: 'good', lines: fitLines, testId: 'glance-key-fit' },
    {
      key: 'learned',
      label: learnedFactTexts.glanceLabel,
      tone: 'staff',
      lines: learnedGlanceLines(learnedFacts, memoFacts),
      testId: 'glance-key-learned',
    },
    {
      key: 'feature',
      label: texts.feature,
      tone: 'neutral',
      lines: featureLines,
      testId: 'glance-key-feature',
      listTestId: highlights.length > 0 ? 'company-highlights' : undefined,
    },
    {
      key: 'check',
      label: texts.check,
      tone: 'warn',
      lines: checkLines,
      testId: 'glance-key-check',
    },
  ];
  return groups.filter((group) => group.lines.length > 0);
}
