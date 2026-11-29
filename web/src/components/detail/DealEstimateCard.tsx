// 기업 상세 "예상 거래" 칸(#1025, PM 결정 2026-11-30). 재무정보(상대 회사 숫자) 아래에 놓는 거산 쪽 숫자.
// 담당자가 직접 적은 추정(예상 연 매출 · 원가 · 단가)만 보이고, 프로그램은 빼기(이익)와 성사율 곱하기(기대값)만 한다.
// 프로그램이 단가 · 견적 금액을 정해 주지 않는다(CON-23). 이 값은 영업 코치 · 엑셀 · 보고서로 나가지 않는다.
//   적혀 있으면 — 숫자 세 칸 + 단가 · 기준 한 줄 + 지금 단계의 성사율 상자 + "지난 값 n개"
//   [고치기] · [예상 금액 적기] — 그 자리에 입력 칸이 열린다(모달 없음). 고칠 때도 새 줄이 쌓인다
//   아직 없으면 — 점선 한 줄
// 칸이 스스로 읽는다(`GET /opportunities/{oppId}/deal-estimates`). 다른 화면은 `#deal-estimate`로 이 칸에 온다.
import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Button, Input } from 'antd';
import { ApiError } from '../../api/client';
import {
  DEAL_AMOUNT_MAX_MANWON,
  DEAL_BASIS_NOTE_MAX_LENGTH,
  DEAL_ESTIMATE_CHANGED_EVENT,
  DEAL_PRICE_UNITS,
  DEAL_UNIT_PRICE_MAX_WON,
  deleteDealEstimate,
  getDealEstimates,
  postDealEstimate,
} from '../../api/dealEstimates';
import type {
  DealEstimate,
  DealEstimateInput,
  DealEstimates,
  DealPriceUnit,
} from '../../api/dealEstimates';
import { dealEstimateTexts as texts, errorTexts, salesStepLabels } from '../../labels/ko';
import {
  accent,
  choiceChip,
  colors,
  detailLayout,
  detailTheme,
  radius,
  typography,
} from '../../theme/tokens';
import { formatManwon, formatRatio } from '../../utils/manwon';
import { formatMonthDay } from '../../utils/time';
import { useFrame } from '../frame/FrameContext';

const HEADING_ID = 'deal-estimate-heading';
/** 다른 화면이 주소 끝에 붙여 이 칸으로 오는 이름(#deal-estimate). */
const ANCHOR_ID = 'deal-estimate';
const HISTORY_ID = 'deal-estimate-history';

type FieldKey = 'revenueManwon' | 'costManwon' | 'unitPriceWon' | 'unitPriceUnit' | 'basisNote';
const FIELD_KEYS: readonly FieldKey[] = [
  'revenueManwon',
  'costManwon',
  'unitPriceWon',
  'unitPriceUnit',
  'basisNote',
];
type FieldErrors = Partial<Record<FieldKey, string>>;

interface Draft {
  revenue: string;
  cost: string;
  unitPrice: string;
  unit: DealPriceUnit | null;
  note: string;
}

const EMPTY_DRAFT: Draft = { revenue: '', cost: '', unitPrice: '', unit: null, note: '' };

const withCommas = (value: number) => value.toLocaleString('ko-KR');

function draftOf(current: DealEstimate | null): Draft {
  if (!current) return EMPTY_DRAFT;
  return {
    revenue: withCommas(current.revenueManwon),
    cost: current.costManwon === null ? '' : withCommas(current.costManwon),
    unitPrice: current.unitPriceWon === null ? '' : withCommas(current.unitPriceWon),
    unit: current.unitPriceUnit,
    note: current.basisNote ?? '',
  };
}

type Parsed = { kind: 'empty' } | { kind: 'invalid' } | { kind: 'number'; value: number };

/** 정수만 받는다. 천 단위 쉼표는 있어도 된다("8,000" · "8000"). 소수점 · 글자 · 음수는 숫자가 아니다. */
export function parseAmount(raw: string): Parsed {
  const text = raw.trim();
  if (text === '') return { kind: 'empty' };
  if (!/^(\d+|\d{1,3}(,\d{3})+)$/.test(text)) return { kind: 'invalid' };
  return { kind: 'number', value: Number(text.replace(/,/g, '')) };
}

/** 이익률(%). 서버와 같은 0.5 올림: floor((200 × 이익 + 매출) ÷ (2 × 매출)). */
export function marginPercent(revenue: number, profit: number): number | null {
  if (revenue <= 0) return null;
  return Math.floor((200 * profit + revenue) / (2 * revenue));
}

/** 글자 수는 서버(파이썬)처럼 코드 포인트로 센다. */
const lengthOf = (text: string) => [...text].length;

function inRange(
  parsed: Parsed,
  min: number,
  max: number,
): parsed is { kind: 'number'; value: number } {
  return parsed.kind === 'number' && parsed.value >= min && parsed.value <= max;
}

/** 적은 값을 서버 한도와 같은 기준으로 본다. 오류가 없을 때만 보낼 값(input)이 있다. */
function check(draft: Draft): { errors: FieldErrors; input: DealEstimateInput | null } {
  const errors: FieldErrors = {};
  const amountMax = withCommas(DEAL_AMOUNT_MAX_MANWON);
  const revenue = parseAmount(draft.revenue);
  if (revenue.kind === 'empty') errors.revenueManwon = texts.revenueRequired;
  else if (revenue.kind === 'invalid') errors.revenueManwon = texts.notNumber;
  else if (!inRange(revenue, 1, DEAL_AMOUNT_MAX_MANWON))
    errors.revenueManwon = texts.manwonRange(1, amountMax);

  const cost = parseAmount(draft.cost);
  if (cost.kind === 'invalid') errors.costManwon = texts.notNumber;
  else if (cost.kind === 'number' && !inRange(cost, 0, DEAL_AMOUNT_MAX_MANWON))
    errors.costManwon = texts.manwonRange(0, amountMax);

  const unitPrice = parseAmount(draft.unitPrice);
  if (unitPrice.kind === 'invalid') errors.unitPriceWon = texts.notNumber;
  else if (unitPrice.kind === 'number' && !inRange(unitPrice, 1, DEAL_UNIT_PRICE_MAX_WON))
    errors.unitPriceWon = texts.wonRange(1, withCommas(DEAL_UNIT_PRICE_MAX_WON));
  else if (unitPrice.kind === 'number' && draft.unit === null)
    errors.unitPriceUnit = texts.unitRequired;
  else if (unitPrice.kind === 'empty' && draft.unit !== null)
    errors.unitPriceWon = texts.unitWithoutPrice;

  const note = draft.note.trim();
  if (lengthOf(note) > DEAL_BASIS_NOTE_MAX_LENGTH)
    errors.basisNote = texts.noteTooLong(DEAL_BASIS_NOTE_MAX_LENGTH);

  if (Object.keys(errors).length > 0 || revenue.kind !== 'number') return { errors, input: null };
  return {
    errors,
    input: {
      revenueManwon: revenue.value,
      costManwon: cost.kind === 'number' ? cost.value : null,
      unitPriceWon: unitPrice.kind === 'number' ? unitPrice.value : null,
      unitPriceUnit: unitPrice.kind === 'number' ? draft.unit : null,
      basisNote: note === '' ? null : note,
    },
  };
}

/** 저장 전 미리 보기에 쓸 이익. 매출 · 원가가 둘 다 한도 안의 숫자일 때만. */
function previewOf(draft: Draft): { profit: number; margin: number | null } | null {
  const revenue = parseAmount(draft.revenue);
  const cost = parseAmount(draft.cost);
  if (!inRange(revenue, 1, DEAL_AMOUNT_MAX_MANWON) || !inRange(cost, 0, DEAL_AMOUNT_MAX_MANWON))
    return null;
  const profit = revenue.value - cost.value;
  return { profit, margin: marginPercent(revenue.value, profit) };
}

const unitPriceText = (row: DealEstimate) =>
  row.unitPriceWon !== null && row.unitPriceUnit !== null
    ? texts.unitPrice(texts.priceUnit[row.unitPriceUnit], withCommas(row.unitPriceWon))
    : null;

/** 지난 값 한 줄. 없는 조각은 뺀다. */
function historyLine(row: DealEstimate): string {
  return [
    formatMonthDay(row.createdAt),
    texts.historyRevenue(formatManwon(row.revenueManwon)),
    row.costManwon !== null ? texts.historyCost(formatManwon(row.costManwon)) : null,
    row.profitManwon !== null
      ? texts.historyProfit(formatManwon(row.profitManwon), row.marginPercent)
      : null,
    unitPriceText(row),
    row.basisNote ? texts.quoted(row.basisNote) : null,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
}

const small = { color: colors.textDimmed, fontSize: detailLayout.smallFont } as const;
/** 글 속 작은 단추([고치기] · [지우기] · [지난 값 n개]): 둘레 글과 같은 크기로. */
const linkButton = {
  padding: 0,
  height: 'auto',
  fontSize: typography.fontSizeSecondary - 1,
} as const;
const errorLine = { color: colors.error, fontSize: typography.fontSizeSecondary } as const;
const smallButton = { fontSize: typography.fontSizeSecondary - 1 } as const;
const errorStyle = { color: colors.error, fontSize: detailLayout.smallFont } as const;

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: DealEstimates };

export interface DealEstimateCardProps {
  oppId: string;
  /**
   * 값이 바뀌면 조용히 다시 읽는다. 같은 화면에서 영업 단계가 바뀌면 성사율 상자가 달라지므로
   * 페이지가 기록 저장 횟수 같은 값을 넘긴다. 안 주면 처음 한 번만 읽는다.
   */
  refreshKey?: string | number;
}

/** 회사가 바뀌면 통째로 새로 그린다(입력 중이던 값 · 펼친 상태가 다른 회사로 넘어가지 않게). */
export default function DealEstimateCard({ oppId, refreshKey }: DealEstimateCardProps) {
  return <DealEstimateBody key={oppId} oppId={oppId} refreshKey={refreshKey} />;
}

function DealEstimateBody({ oppId, refreshKey }: DealEstimateCardProps) {
  const { staffKey, canRecord } = useFrame();
  const uid = useId();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // 저장 · 지우기가 시작될 때와 끝날 때 올린다. 그 사이에 걸친 읽기 응답은 옛 값일 수 있어 버린다.
  const writes = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const startedAt = writes.current;
    getDealEstimates(oppId, controller.signal)
      .then((envelope) => {
        if (controller.signal.aborted || writes.current !== startedAt) return;
        setLoad({ status: 'ready', data: envelope.data });
      })
      .catch(() => {
        if (controller.signal.aborted || writes.current !== startedAt) return;
        setLoad({ status: 'error' });
      });
    return () => controller.abort();
  }, [oppId, attempt, refreshKey]);

  // 영업 홈 · 영업 분석의 [적기 →] 링크(주소 끝 "#deal-estimate")로 왔으면, 값을 다 읽은 뒤 이 칸을 화면 가운데로 옮긴다.
  // 상세는 뒤늦게 그려지므로 브라우저가 주소 끝 이름만으로는 이 칸을 찾아오지 못한다. 회사마다 한 번만 한다.
  const arrivedFor = useRef<string | null>(null);
  const loaded = load.status === 'ready';
  useEffect(() => {
    if (!loaded || arrivedFor.current === oppId) return;
    arrivedFor.current = oppId;
    if (window.location.hash !== `#${ANCHOR_ID}`) return;
    const target = document.getElementById(ANCHOR_ID);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'center' });
    }
  }, [loaded, oppId]);

  const canWrite = canRecord && Boolean(staffKey);

  function notifyChanged() {
    window.dispatchEvent(new CustomEvent(DEAL_ESTIMATE_CHANGED_EVENT, { detail: { oppId } }));
  }

  function openForm(current: DealEstimate | null) {
    setDraft(draftOf(current));
    setErrors({});
    setFormError(null);
    setConfirmId(null);
    setRemoveError(null);
  }

  function closeForm() {
    setDraft(null);
    setErrors({});
    setFormError(null);
  }

  /** 칸을 고치면 그 칸(과 짝인 칸)의 오류 글을 지운다. */
  function change(patch: Partial<Draft>, ...cleared: FieldKey[]) {
    setDraft((before) => (before ? { ...before, ...patch } : before));
    setErrors((before) => {
      if (!cleared.some((key) => before[key])) return before;
      const next = { ...before };
      for (const key of cleared) delete next[key];
      return next;
    });
  }

  /** 칸을 떠날 때 숫자면 천 단위 쉼표를 붙여 다시 보인다. */
  function tidy(field: 'revenue' | 'cost' | 'unitPrice') {
    setDraft((before) => {
      if (!before) return before;
      const parsed = parseAmount(before[field]);
      if (parsed.kind !== 'number' || !Number.isSafeInteger(parsed.value)) return before;
      return { ...before, [field]: withCommas(parsed.value) };
    });
  }

  async function save() {
    if (!draft || !staffKey || saving) return;
    const checked = check(draft);
    if (!checked.input) {
      setErrors(checked.errors);
      setFormError(null);
      return;
    }
    setSaving(true);
    setErrors({});
    setFormError(null);
    writes.current += 1;
    try {
      const envelope = await postDealEstimate(oppId, checked.input, staffKey);
      setLoad({ status: 'ready', data: envelope.data });
      setDraft(null);
      notifyChanged();
    } catch (caught) {
      if (caught instanceof ApiError) {
        // 400의 fields[].path를 그 칸 아래에 보인다. 칸을 모르는 오류와 403 등은 한 줄로.
        const mapped: FieldErrors = {};
        const rest: string[] = [];
        for (const field of caught.body.fields ?? []) {
          const key = FIELD_KEYS.find((candidate) => candidate === field.path);
          if (!key) rest.push(field.message);
          else mapped[key] = mapped[key] ? `${mapped[key]} ${field.message}` : field.message;
        }
        setErrors(mapped);
        setFormError(
          Object.keys(mapped).length > 0 && rest.length === 0
            ? null
            : `${texts.saveFailed} (${[caught.body.message, ...rest].join(' ')})`,
        );
      } else {
        setFormError(`${texts.saveFailed} (${errorTexts.network})`);
      }
    } finally {
      writes.current += 1;
      setSaving(false);
    }
  }

  async function remove(estimateId: string) {
    if (!staffKey || removing) return;
    setRemoving(true);
    setRemoveError(null);
    writes.current += 1;
    try {
      const envelope = await deleteDealEstimate(oppId, estimateId, staffKey);
      setLoad({ status: 'ready', data: envelope.data });
      setConfirmId(null);
      notifyChanged();
    } catch (caught) {
      const detail = caught instanceof ApiError ? caught.body.message : errorTexts.network;
      setRemoveError(`${texts.removeFailed} (${detail})`);
    } finally {
      writes.current += 1;
      setRemoving(false);
    }
  }

  const sectionStyle: CSSProperties = {
    background: colors.bgContainer,
    border: `1px solid ${detailTheme.border}`,
    borderRadius: detailTheme.radius,
    padding: detailLayout.cardPadding,
    display: 'grid',
    gap: 10,
    minWidth: 0,
    // 좁은 반 폭 칸: 낱말 중간에서 끊지 않되, 칸보다 긴 낱말은 넘치지 않게 끊는다.
    wordBreak: 'keep-all',
    overflowWrap: 'anywhere',
    // 다른 화면에서 #deal-estimate로 왔을 때 칸이 화면 맨 위에 딱 붙지 않게(영업 분석 피드백 칸과 같은 값).
    scrollMarginTop: 16,
  };
  const headRow: CSSProperties = {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '4px 8px',
    minWidth: 0,
  };
  const bar = (
    <span
      aria-hidden="true"
      style={{
        width: 4,
        height: 17,
        borderRadius: 2,
        background: detailLayout.blockBar,
        flex: 'none',
        alignSelf: 'center',
      }}
    />
  );
  const heading = (
    <h2
      id={HEADING_ID}
      style={{ margin: 0, fontSize: detailLayout.cardTitleSize, fontWeight: 700 }}
    >
      {texts.title}
    </h2>
  );
  const section = (state: string, children: ReactNode, style: CSSProperties = sectionStyle) => (
    <section
      id={ANCHOR_ID}
      aria-labelledby={HEADING_ID}
      data-testid="deal-estimate"
      data-state={state}
      style={style}
    >
      {children}
    </section>
  );
  const footnote = (
    <p data-testid="deal-estimate-footnote" style={{ ...small, margin: 0 }}>
      {texts.footnote}
    </p>
  );

  if (load.status === 'loading') {
    return section(
      'loading',
      <div style={headRow} aria-busy="true">
        {bar}
        {heading}
        <span role="status" data-testid="deal-estimate-loading" style={small}>
          {texts.loading}
        </span>
      </div>,
    );
  }

  if (load.status === 'error') {
    return section(
      'error',
      <div style={headRow}>
        {bar}
        {heading}
        <span role="alert" data-testid="deal-estimate-load-error" style={errorLine}>
          {texts.loadFailed}
        </span>
        <Button
          size="small"
          style={smallButton}
          onClick={() => {
            setLoad({ status: 'loading' });
            setAttempt((count) => count + 1);
          }}
          data-testid="deal-estimate-retry"
        >
          {texts.retry}
        </Button>
      </div>,
    );
  }

  const { current, history, stage, expected } = load.data;

  if (draft) {
    const preview = previewOf(draft);
    const noteLeft = DEAL_BASIS_NOTE_MAX_LENGTH - lengthOf(draft.note.trim());
    const ids = {
      revenue: `${uid}-revenue`,
      cost: `${uid}-cost`,
      unitPrice: `${uid}-unit-price`,
      unit: `${uid}-unit`,
      note: `${uid}-note`,
    };
    const fieldBox: CSSProperties = { display: 'grid', gap: 4, minWidth: 0, alignContent: 'start' };
    const labelStyle: CSSProperties = { fontSize: typography.fontSizeSecondary, fontWeight: 600 };
    const fieldError = (key: FieldKey, id: string) =>
      errors[key] ? (
        <span
          id={`${id}-error`}
          role="alert"
          data-testid={`deal-estimate-error-${key}`}
          style={errorStyle}
        >
          {errors[key]}
        </span>
      ) : null;
    const describedBy = (key: FieldKey, id: string, helpId?: string) =>
      [errors[key] ? `${id}-error` : null, helpId ?? null].filter(Boolean).join(' ') || undefined;
    const amountField = (
      field: 'revenue' | 'cost' | 'unitPrice',
      key: FieldKey,
      id: string,
      label: string,
      help: string,
      suffix: string,
      autoFocus = false,
    ) => (
      <div style={fieldBox}>
        <label htmlFor={id} style={labelStyle}>
          {label}
        </label>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <Input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            autoFocus={autoFocus}
            value={draft[field]}
            disabled={saving}
            status={errors[key] ? 'error' : undefined}
            aria-invalid={errors[key] ? 'true' : undefined}
            aria-describedby={describedBy(key, id, `${id}-help`)}
            onChange={(event) =>
              field === 'unitPrice'
                ? change({ unitPrice: event.target.value }, 'unitPriceWon', 'unitPriceUnit')
                : change({ [field]: event.target.value }, key)
            }
            onBlur={() => tidy(field)}
            style={{ width: 124, minWidth: 0, textAlign: 'right' }}
            data-testid={`deal-estimate-input-${field}`}
          />
          <span style={{ color: colors.textSecondary, whiteSpace: 'nowrap' }}>{suffix}</span>
        </span>
        <span id={`${id}-help`} style={small}>
          {help}
        </span>
        {fieldError(key, id)}
      </div>
    );

    return section(
      'editing',
      <>
        <div style={headRow}>
          {bar}
          {heading}
          <span data-testid="deal-estimate-hint" style={small}>
            {current ? texts.hintEditing : texts.hintNew}
          </span>
        </div>
        <form
          noValidate
          data-testid="deal-estimate-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          style={{ display: 'grid', gap: 12, minWidth: 0 }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 18px', minWidth: 0 }}>
            {amountField(
              'revenue',
              'revenueManwon',
              ids.revenue,
              texts.revenueLabel,
              texts.revenueHelp,
              texts.manwonSuffix,
              true,
            )}
            {amountField(
              'cost',
              'costManwon',
              ids.cost,
              texts.costLabel,
              texts.costHelp,
              texts.manwonSuffix,
            )}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 18px', minWidth: 0 }}>
            {amountField(
              'unitPrice',
              'unitPriceWon',
              ids.unitPrice,
              texts.unitPriceLabel,
              texts.unitPriceHelp,
              texts.wonSuffix,
            )}
            <div style={fieldBox}>
              <span id={ids.unit} style={labelStyle}>
                {texts.unitLabel}
              </span>
              <div
                role="group"
                aria-labelledby={ids.unit}
                aria-describedby={describedBy('unitPriceUnit', ids.unit)}
                style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}
              >
                {DEAL_PRICE_UNITS.map((unit) => {
                  const on = draft.unit === unit;
                  const look = on ? choiceChip.selected : choiceChip.idle;
                  return (
                    <button
                      key={unit}
                      type="button"
                      aria-pressed={on}
                      disabled={saving}
                      onClick={() =>
                        change({ unit: on ? null : unit }, 'unitPriceUnit', 'unitPriceWon')
                      }
                      data-testid={`deal-estimate-unit-${unit}`}
                      style={{
                        border: `1px solid ${look.border}`,
                        background: look.bg,
                        color: look.fg,
                        fontWeight: on ? choiceChip.selected.fontWeight : 400,
                        borderRadius: radius.controlSm,
                        padding: '5px 10px',
                        fontSize: typography.fontSizeSecondary,
                        fontFamily: 'inherit',
                        cursor: saving ? 'default' : 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {texts.priceUnit[unit]}
                    </button>
                  );
                })}
              </div>
              {fieldError('unitPriceUnit', ids.unit)}
            </div>
          </div>
          <div style={fieldBox}>
            <label htmlFor={ids.note} style={labelStyle}>
              {texts.noteLabel(DEAL_BASIS_NOTE_MAX_LENGTH)}
            </label>
            <Input
              id={ids.note}
              autoComplete="off"
              value={draft.note}
              disabled={saving}
              placeholder={texts.notePlaceholder}
              status={errors.basisNote || noteLeft < 0 ? 'error' : undefined}
              aria-invalid={errors.basisNote ? 'true' : undefined}
              aria-describedby={describedBy('basisNote', ids.note, `${ids.note}-left`)}
              onChange={(event) => change({ note: event.target.value }, 'basisNote')}
              data-testid="deal-estimate-input-note"
            />
            <span
              id={`${ids.note}-left`}
              data-testid="deal-estimate-note-left"
              style={noteLeft < 0 ? errorStyle : small}
            >
              {texts.noteLeft(noteLeft)}
            </span>
            {fieldError('basisNote', ids.note)}
          </div>
          {preview ? (
            <div
              data-testid="deal-estimate-preview"
              style={{
                background: accent.soft,
                borderRadius: radius.control,
                padding: '8px 12px',
                fontSize: typography.fontSizeSecondary,
                overflowWrap: 'anywhere',
              }}
            >
              {texts.previewLead} {texts.profit} <strong>{formatManwon(preview.profit)}</strong>
              {preview.margin !== null ? (
                <>
                  {' · '}
                  <strong>{texts.margin(preview.margin)}</strong>
                </>
              ) : null}{' '}
              <span style={small}>{texts.previewNote}</span>
            </div>
          ) : null}
          {formError ? (
            <span role="alert" data-testid="deal-estimate-form-error" style={errorLine}>
              {formError}
            </span>
          ) : null}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
            <Button
              type="primary"
              htmlType="submit"
              loading={saving}
              disabled={saving}
              data-testid="deal-estimate-save"
            >
              {texts.save}
            </Button>
            <Button disabled={saving} onClick={closeForm} data-testid="deal-estimate-cancel">
              {texts.cancel}
            </Button>
          </div>
        </form>
        {footnote}
      </>,
    );
  }

  if (!current) {
    return section(
      'empty',
      <div style={{ ...headRow, gap: '6px 10px' }}>
        {bar}
        {heading}
        <span
          data-testid="deal-estimate-empty"
          style={{
            color: colors.textSecondary,
            fontSize: typography.fontSizeSecondary,
            // 좁은 칸에서는 제목 아래 한 줄로 내려가고, 넓은 칸에서는 제목 옆에 붙는다.
            flex: '1 1 220px',
            minWidth: 0,
          }}
        >
          {texts.empty} · {texts.emptyHint(salesStepLabels.DEMAND_CONFIRMED)}
        </span>
        {canWrite ? (
          <Button type="primary" onClick={() => openForm(null)} data-testid="deal-estimate-add">
            {texts.add}
          </Button>
        ) : null}
      </div>,
      { ...sectionStyle, border: `1px dashed ${colors.border}` },
    );
  }

  const confirmRow = (estimateId: string, note: string | null) => (
    <span
      role="group"
      aria-label={texts.removeConfirm}
      data-testid="deal-estimate-remove-confirm"
      style={{
        display: 'inline-flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '4px 8px',
        fontSize: typography.fontSizeSecondary - 1,
        color: colors.text,
      }}
    >
      <span>{texts.removeConfirm}</span>
      {note ? <span style={small}>{note}</span> : null}
      <Button
        size="small"
        danger
        style={smallButton}
        loading={removing}
        disabled={removing}
        onClick={() => void remove(estimateId)}
        data-testid="deal-estimate-remove-yes"
      >
        {texts.remove}
      </Button>
      <Button
        size="small"
        style={smallButton}
        disabled={removing}
        onClick={() => {
          setConfirmId(null);
          setRemoveError(null);
        }}
        data-testid="deal-estimate-remove-no"
      >
        {texts.cancel}
      </Button>
    </span>
  );
  const askRemove = (estimateId: string) => {
    setConfirmId(estimateId);
    setRemoveError(null);
  };

  const stats: { key: string; label: string; value: string; sub: string | null }[] = [
    { key: 'revenue', label: texts.revenue, value: formatManwon(current.revenueManwon), sub: null },
    {
      key: 'cost',
      label: texts.cost,
      value: current.costManwon !== null ? formatManwon(current.costManwon) : texts.costMissing,
      sub: null,
    },
    {
      key: 'profit',
      label: texts.profit,
      value:
        current.profitManwon !== null ? formatManwon(current.profitManwon) : texts.profitMissing,
      sub:
        current.profitManwon === null
          ? texts.profitNeedsCost
          : current.marginPercent !== null
            ? texts.margin(current.marginPercent)
            : null,
    },
  ];

  const unitPrice = unitPriceText(current);
  const metaParts: ReactNode[] = [
    unitPrice ? (
      <>
        {texts.unitPriceLead} <strong style={{ color: colors.text }}>{unitPrice}</strong>
      </>
    ) : null,
    current.basisNote ? `${texts.basisLead} ${texts.quoted(current.basisNote)}` : null,
    current.staffName ?? current.staffKey,
    formatMonthDay(current.createdAt),
  ].filter(Boolean);

  const stepLabel = stage.salesStep ? (salesStepLabels[stage.salesStep] ?? stage.salesStep) : null;
  let stageBody: ReactNode;
  let stageKind: string;
  if (stepLabel && stage.winRate && stage.winRate.ratio !== null) {
    stageKind = 'rate';
    stageBody = (
      <>
        <div>
          {texts.stageLead} <strong>{stepLabel}</strong>
          {texts.stageRateJoin} <strong>{formatRatio(stage.winRate.ratio)}</strong>{' '}
          <span style={small}>{texts.stageSample(stage.winRate.closed, stage.winRate.won)}</span>
        </div>
        {expected ? (
          <div data-testid="deal-estimate-expected">
            → {texts.expectedRevenue} <strong>{formatManwon(expected.revenueManwon)}</strong>
            {expected.profitManwon !== null ? (
              <>
                {' · '}
                {texts.expectedProfit} <strong>{formatManwon(expected.profitManwon)}</strong>
              </>
            ) : null}
          </div>
        ) : null}
      </>
    );
  } else if (stepLabel && stage.winRate) {
    stageKind = 'held';
    stageBody = (
      <div>
        {texts.stageLead} <strong>{stepLabel}</strong>
        {texts.stageHeld(stage.winRate.closed)}
      </div>
    );
  } else if (stage.status === 'WON') {
    stageKind = 'won';
    stageBody = <div>{texts.wonCompany}</div>;
  } else if (stage.status === 'LOST' || stage.status === 'ON_HOLD') {
    stageKind = 'closed';
    stageBody = <div>{texts.notInProgress}</div>;
  } else {
    // 영업 기록이 없거나, 기록은 있어도 아직 접촉을 시작하지 않아 영업 분석 대상이 아닌 회사.
    stageKind = 'not-contacted';
    stageBody = <div>{texts.notContacted}</div>;
  }

  return section(
    'filled',
    <>
      <div style={headRow}>
        {bar}
        {heading}
        <span data-testid="deal-estimate-hint" style={small}>
          {texts.hint}
        </span>
        {canWrite ? (
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 10 }}>
            <Button
              size="small"
              type="link"
              style={linkButton}
              disabled={removing}
              onClick={() => openForm(current)}
              data-testid="deal-estimate-edit"
            >
              {texts.edit}
            </Button>
            <Button
              size="small"
              type="link"
              danger
              style={linkButton}
              disabled={removing || confirmId === current.estimateId}
              aria-label={texts.removeCurrentAria}
              onClick={() => askRemove(current.estimateId)}
              data-testid="deal-estimate-remove-current"
            >
              {texts.remove}
            </Button>
          </span>
        ) : null}
      </div>
      {confirmId === current.estimateId
        ? confirmRow(current.estimateId, history.length > 0 ? texts.removeCurrentNote : null)
        : null}
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 84px), 1fr))',
          gap: '10px 14px',
          margin: 0,
          minWidth: 0,
        }}
      >
        {stats.map((stat) => (
          <div
            key={stat.key}
            data-testid={`deal-estimate-${stat.key}`}
            style={{ display: 'grid', gap: 2, minWidth: 0, alignContent: 'start' }}
          >
            <dt style={small}>{stat.label}</dt>
            <dd style={{ margin: 0, display: 'grid', gap: 2, minWidth: 0 }}>
              <strong
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  letterSpacing: -0.3,
                  overflowWrap: 'anywhere',
                }}
              >
                {stat.value}
              </strong>
              {stat.sub ? (
                <span style={{ color: colors.textSecondary, fontSize: detailLayout.smallFont }}>
                  {stat.sub}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      <div
        data-testid="deal-estimate-meta"
        style={{
          color: colors.textSecondary,
          fontSize: typography.fontSizeSecondary - 1,
          overflowWrap: 'anywhere',
        }}
      >
        {metaParts.map((part, index) => (
          <span key={index}>
            {index > 0 ? ' · ' : null}
            {part}
          </span>
        ))}
      </div>
      <div
        data-testid="deal-estimate-stage"
        data-kind={stageKind}
        style={{
          background: accent.soft,
          borderRadius: radius.control,
          padding: '9px 12px',
          fontSize: typography.fontSizeSecondary,
          display: 'grid',
          gap: 2,
          minWidth: 0,
          overflowWrap: 'anywhere',
        }}
      >
        {stageBody}
      </div>
      {history.length > 0 ? (
        <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
          <div>
            <Button
              size="small"
              type="link"
              style={linkButton}
              aria-expanded={historyOpen}
              aria-controls={HISTORY_ID}
              onClick={() => setHistoryOpen((open) => !open)}
              data-testid="deal-estimate-history-toggle"
            >
              {texts.history(history.length)}{' '}
              <span aria-hidden="true">{historyOpen ? '▴' : '▾'}</span>
            </Button>
          </div>
          {historyOpen ? (
            <ul
              id={HISTORY_ID}
              data-testid="deal-estimate-history"
              style={{
                listStyle: 'none',
                margin: 0,
                padding: '0 0 0 10px',
                borderLeft: `2px solid ${detailTheme.border}`,
                display: 'grid',
                gap: 4,
                minWidth: 0,
              }}
            >
              {history.map((row) => (
                <li
                  key={row.estimateId}
                  data-testid="deal-estimate-history-row"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    gap: '2px 8px',
                    color: colors.textSecondary,
                    fontSize: detailLayout.smallFont,
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                  }}
                >
                  <span style={{ minWidth: 0 }}>{historyLine(row)}</span>
                  {canWrite && confirmId !== row.estimateId ? (
                    <Button
                      size="small"
                      type="link"
                      danger
                      style={{ ...linkButton, fontSize: detailLayout.smallFont }}
                      disabled={removing}
                      aria-label={texts.removeHistoryAria(formatMonthDay(row.createdAt) ?? '')}
                      onClick={() => askRemove(row.estimateId)}
                      data-testid="deal-estimate-remove-history"
                    >
                      {texts.remove}
                    </Button>
                  ) : null}
                  {confirmId === row.estimateId ? confirmRow(row.estimateId, null) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {removeError ? (
        <span role="alert" data-testid="deal-estimate-remove-error" style={errorLine}>
          {removeError}
        </span>
      ) : null}
      {footnote}
    </>,
  );
}
