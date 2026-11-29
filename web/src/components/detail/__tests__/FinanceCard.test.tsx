// #1020 기업 상세 "재무" 칸: 억 · 만 단위, 같은 해 비율, 접기 · 펼치기와 브라우저 기억.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { FinancialAmount } from '../../../api/types';
import FinanceCard, { FINANCE_HIDDEN_STORAGE_KEY, formatKrwShort } from '../FinanceCard';

const FSC = 'https://www.data.go.kr/data/15043459/openapi.do';
const amount = (amountKrw: string, fiscalYear = 2025): FinancialAmount => ({
  amountKrw,
  fiscalYear,
  sourceName: '금융위원회 기업 재무정보',
  sourceUrl: FSC,
  statementScope: 'OFS',
});
const revenue = {
  amountKrw: '2857247000',
  fiscalYear: 2025,
  sourceName: '금융위원회 기업 재무정보',
  sourceUrl: FSC,
};
const metrics = {
  operatingProfit: amount('231434000'),
  netIncome: amount('86853000'),
  totalAssets: amount('5508777000'),
  totalLiabilities: amount('3267666000'),
};

afterEach(() => window.localStorage.clear());

describe('formatKrwShort', () => {
  it.each([
    ['2857247000', '28.6억'],
    ['3200000000', '32억'],
    ['86853000', '8,685만'],
    ['-1234567', '-123만'],
    ['1500000000000', '1.5조'],
    ['5000', '5,000원'],
    ['0', '0원'],
    ['abc', 'abc'],
  ])('%s원은 %s로 보인다', (input, expected) => {
    expect(formatKrwShort(input)).toBe(expected);
  });
});

describe('FinanceCard', () => {
  // (바뀜 #1024, PM 결정 2026-11-30 캔버스 "7-수정안 3") 예전 기대(#1020): 부채 아래 "자산 55.1억의 59%",
  // 연매출 아래 "2025년 결산". 네 칸을 반 폭에 나란히 두려고 짧게 줄이고 결산 · 자산 금액은 출처 줄로 옮겼다.
  it('Given 같은 해 매출 · 자산 When 펼친 칸 Then 영업이익은 "매출의 8%", 부채는 "자산의 59%", 출처 줄에 결산 · 자산 금액', () => {
    render(<FinanceCard annualRevenue={revenue} financialMetrics={metrics} />);
    expect(screen.getByTestId('detail-finance-revenue')).toHaveTextContent('28.6억2025년');
    expect(screen.getByTestId('detail-finance-revenue')).not.toHaveTextContent('결산');
    expect(screen.getByTestId('detail-finance-operatingProfit')).toHaveTextContent(
      '2.3억매출의 8%',
    );
    expect(screen.getByTestId('detail-finance-netIncome')).toHaveTextContent('8,685만');
    expect(screen.getByTestId('detail-finance-liabilities')).toHaveTextContent('32.7억자산의 59%');
    expect(screen.getByTestId('detail-finance-source')).toHaveTextContent(
      '2025년 결산 · 개별 재무제표 · 자산 55.1억 · 출처',
    );
    // 출처는 한 번만.
    expect(screen.getByRole('region', { name: '재무정보' })).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('Given 해가 다른 매출 When 펼친 칸 Then 비율 대신 결산연도를 보이고 출처 줄에 두 해를 모두 적는다', () => {
    render(
      <FinanceCard
        annualRevenue={{ ...revenue, fiscalYear: 2024 }}
        financialMetrics={{ ...metrics, totalAssets: null }}
      />,
    );
    // (바뀜 #1024) 예전 기대: 칸 아래 "2025년 결산". 이제 "2025년"(결산은 출처 줄).
    expect(screen.getByTestId('detail-finance-operatingProfit')).toHaveTextContent('2025년');
    expect(screen.getByTestId('detail-finance-operatingProfit')).not.toHaveTextContent('매출의');
    expect(screen.getByTestId('detail-finance-liabilities')).toHaveTextContent('2025년');
    expect(screen.getByTestId('detail-finance-liabilities')).not.toHaveTextContent('자산의');
    expect(screen.getByTestId('detail-finance-source')).toHaveTextContent(
      '2025년 결산 · 2024년 결산 · 개별 재무제표',
    );
  });

  it('Given 펼친 칸 When [접기]를 누르면 Then 제목 줄만 남고 브라우저가 기억해 다음에도 접혀 열린다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<FinanceCard annualRevenue={revenue} financialMetrics={metrics} />);
    const section = screen.getByRole('region', { name: '재무정보' });
    expect(section).toHaveAttribute('data-state', 'open');
    await user.click(within(section).getByRole('button', { name: '재무정보 칸 접기' }));
    expect(section).toHaveAttribute('data-state', 'hidden');
    expect(within(section).queryByTestId('detail-finance-revenue')).not.toBeInTheDocument();
    expect(within(section).getByTestId('detail-finance-hidden-summary')).toHaveTextContent(
      '숨김 · 2025년 결산 4개 항목',
    );
    expect(window.localStorage.getItem(FINANCE_HIDDEN_STORAGE_KEY)).toBe('true');
    unmount();

    render(<FinanceCard annualRevenue={revenue} financialMetrics={metrics} />);
    const again = screen.getByRole('region', { name: '재무정보' });
    expect(again).toHaveAttribute('data-state', 'hidden');
    await user.click(within(again).getByRole('button', { name: '재무정보 칸 펼치기' }));
    expect(again).toHaveAttribute('data-state', 'open');
    expect(window.localStorage.getItem(FINANCE_HIDDEN_STORAGE_KEY)).toBeNull();
  });

  it('Given 공시 재무가 하나도 없다 When 칸 Then "공시 재무 없음" 한 줄이고 단추가 없다', () => {
    render(<FinanceCard annualRevenue={null} financialMetrics={null} />);
    const section = screen.getByRole('region', { name: '재무정보' });
    expect(section).toHaveAttribute('data-state', 'none');
    expect(within(section).getByTestId('detail-finance-none')).toHaveTextContent('공시 재무 없음');
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
  });
});
