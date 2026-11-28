// 영업 분석 › 상대 반응 카드 바로 아래 "클레임이 있었던 거래처"(#1002, PM 결정 2026-11-29).
// 클레임은 그 거래처에 대한 중요한 내용이라, 상대 반응 카드의 "걸린 부분 › 클레임" 조각을 눌러야만 보이던 회사를
// 놓치지 않게 따로 모아 보인다. 카드가 이미 읽은 같은 응답(같은 기간)을 받아 쓰고 요청을 더 보내지 않는다.
// 고른 [이것만 보기] 묶음과 상관없이 늘 전체(기간 안) 클레임을 보인다.
// 클레임이 0건이면 아무것도 그리지 않는다(빈 안내도 없다). 못 읽었을 때의 안내는 카드 하나에서만 한다.
// 색만으로 가르지 않게 "클레임 n건" 글이 늘 함께 있다. 내부 참고라 엑셀 · AI로 내보내는 단추를 두지 않는다.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { SalesReactions } from '../../api/salesAnalysis';
import type { SalesQuestions } from '../../api/types';
import {
  CLAIM_ANSWER,
  claimTexts as texts,
  labelFor,
  reactionAnalysisTexts,
  salesAnalysisTexts,
} from '../../labels/ko';
import { accent, chartTheme, colors, radius, tagPalette, typography } from '../../theme/tokens';
import { formatMonthDay } from '../../utils/time';
import { chartSecondary } from '../common/ChartFrame';
import { analysisCell, analysisHead } from './ProcessAnalysisTable';
import { answerText } from './SalesPatterns';
import { claimCompanies } from './claimMath';
import type { ClaimCompany } from './claimMath';

export interface ClaimListProps {
  /** 상대 반응 카드가 읽은 응답 그대로. */
  data: SalesReactions;
  /** 보기 글을 가져올 꼬리 질문 묶음. 못 읽었으면 null(보기 id로 보인다). */
  questions: SalesQuestions | null;
  /** 먼저 보이는 회사 수. 넘으면 [더 보기]. 카드의 접촉 줄과 같은 수를 넘겨받는다. */
  maxRows: number;
}

const cell = { ...analysisCell, verticalAlign: 'middle' } as const;
const small = { fontSize: 12.5, color: colors.textSecondary } as const;

function dayAndMethod(contact: ClaimCompany['contacts'][number]): string {
  const day = formatMonthDay(contact.day) ?? contact.day;
  return `${day} ${labelFor(reactionAnalysisTexts.detail.methods, contact.method)}`;
}

export default function ClaimList({ data, questions, maxRows }: ClaimListProps) {
  const [showAll, setShowAll] = useState(false);
  const companies = claimCompanies(data.contacts);
  if (companies.length === 0) return null;

  const count = companies.reduce((sum, company) => sum + company.contacts.length, 0);
  const visible = showAll ? companies : companies.slice(0, maxRows);
  const processName = (code: string) =>
    data.byProcess.find((row) => row.processCode === code)?.processName ?? code;
  const answerLabel = answerText(questions, CLAIM_ANSWER.questionId, CLAIM_ANSWER.answerId);

  return (
    <section
      aria-labelledby="claim-list-title"
      data-testid="claim-list"
      style={{
        display: 'grid',
        gap: 12,
        minWidth: 0,
        background: chartTheme.cardBg,
        border: `1px solid ${chartTheme.cardBorder}`,
        borderRadius: radius.card,
        padding: 24,
        color: chartTheme.text,
      }}
    >
      <div style={{ display: 'grid', gap: 4 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <h2
            id="claim-list-title"
            style={{ margin: 0, fontSize: typography.fontSizeCardTitle, fontWeight: 600 }}
          >
            {texts.listTitle}
          </h2>
          <span data-testid="claim-list-summary" style={chartSecondary}>
            {texts.summary(count, companies.length)}
          </span>
        </div>
        <p data-testid="claim-list-hint" style={{ margin: 0, ...chartSecondary }}>
          {texts.hint(reactionAnalysisTexts.pies.bad, answerLabel)}
        </p>
      </div>
      <div tabIndex={0} role="region" aria-label={texts.tableLabel} style={{ overflowX: 'auto' }}>
        <table data-testid="claim-list-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              {[texts.columnCompany, texts.columnCount, texts.columnDays, texts.columnParts].map(
                (name) => (
                  <th key={name} scope="col" style={analysisHead}>
                    {name}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {visible.map((company) => {
              const [latest, ...earlier] = company.contacts;
              const parts = [...company.industries, ...company.processCodes.map(processName)];
              return (
                <tr key={company.oppId} data-testid="claim-list-row">
                  <th scope="row" style={{ ...cell, fontWeight: 600 }}>
                    <Link
                      to={`/opportunities/${company.oppId}`}
                      aria-label={salesAnalysisTexts.openCompanyLabel(company.name)}
                      data-testid="claim-list-link"
                      style={{ color: accent.text }}
                    >
                      {company.name}
                    </Link>
                  </th>
                  <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                    <span
                      data-testid="claim-list-count"
                      style={{
                        display: 'inline-block',
                        padding: '2px 10px',
                        borderRadius: radius.tag,
                        background: tagPalette.warn.bg,
                        color: tagPalette.warn.fg,
                        fontSize: typography.fontSizeSecondary,
                        fontWeight: 600,
                        lineHeight: 1.6,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {texts.count(company.contacts.length)}
                    </span>
                  </td>
                  <td style={cell}>
                    <span data-testid="claim-list-latest" style={{ whiteSpace: 'nowrap' }}>
                      {texts.latest(dayAndMethod(latest))}
                    </span>
                    {earlier.length > 0 ? (
                      <span data-testid="claim-list-earlier" style={{ ...small, marginLeft: 8 }}>
                        {texts.earlier(earlier.map(dayAndMethod).join(' · '))}
                      </span>
                    ) : null}
                  </td>
                  <td
                    data-testid="claim-list-parts"
                    style={{
                      ...cell,
                      color: colors.textSecondary,
                      fontSize: typography.fontSizeSecondary,
                    }}
                  >
                    {parts.length > 0 ? parts.join(' · ') : texts.noParts}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {companies.length > visible.length ? (
        <button
          type="button"
          data-testid="claim-list-more"
          onClick={() => setShowAll(true)}
          style={{
            justifySelf: 'start',
            background: 'none',
            border: 'none',
            padding: 0,
            color: accent.text,
            textDecoration: 'underline',
            cursor: 'pointer',
            font: 'inherit',
          }}
        >
          {texts.more(companies.length - visible.length)}
        </button>
      ) : null}
    </section>
  );
}
