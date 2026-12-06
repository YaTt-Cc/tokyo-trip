import type { DayPlan, ExpenseItem, Traveler, TripBudget } from '../types/trip';

export const EXPENSE_CATEGORIES: {
  value: ExpenseItem['category'];
  label: string;
}[] = [
  { value: 'food', label: '餐飲' },
  { value: 'transit', label: '交通' },
  { value: 'hotel', label: '住宿' },
  { value: 'ticket', label: '門票體驗' },
  { value: 'shopping', label: '購物手信' },
  { value: 'other', label: '其他' },
];

export interface TravelerBalance {
  travelerId: string;
  name: string;
  paidJpy: number;
  owedJpy: number;
  netJpy: number; // positive = should receive, negative = should pay
}

export interface SettlementTransfer {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountJpy: number;
}

export interface SettlementSummary {
  totalJpy: number;
  perPersonAvgJpy: number;
  balances: TravelerBalance[];
  transfers: SettlementTransfer[];
  byCategory: { category: ExpenseItem['category']; label: string; totalJpy: number }[];
}

export function computeSettlement(
  expenses: ExpenseItem[],
  travelers: Traveler[]
): SettlementSummary {
  const balanceMap = new Map<string, TravelerBalance>();
  travelers.forEach((t) => {
    balanceMap.set(t.id, {
      travelerId: t.id,
      name: t.name,
      paidJpy: 0,
      owedJpy: 0,
      netJpy: 0,
    });
  });

  const catTotals = new Map<ExpenseItem['category'], number>();
  let totalJpy = 0;

  expenses.forEach((exp) => {
    const amount = Math.max(0, Math.round(exp.amountJpy));
    totalJpy += amount;
    catTotals.set(exp.category, (catTotals.get(exp.category) ?? 0) + amount);

    // Ensure payer exists in map
    if (!balanceMap.has(exp.paidBy)) {
      balanceMap.set(exp.paidBy, {
        travelerId: exp.paidBy,
        name: exp.paidBy,
        paidJpy: 0,
        owedJpy: 0,
        netJpy: 0,
      });
    }
    const payer = balanceMap.get(exp.paidBy)!;
    payer.paidJpy += amount;

    const participants =
      exp.splitAmong.length > 0 ? exp.splitAmong : travelers.map((t) => t.id);
    if (participants.length === 0) return;

    const baseShare = Math.floor(amount / participants.length);
    let remainder = amount - baseShare * participants.length;

    participants.forEach((pid) => {
      if (!balanceMap.has(pid)) {
        balanceMap.set(pid, {
          travelerId: pid,
          name: pid,
          paidJpy: 0,
          owedJpy: 0,
          netJpy: 0,
        });
      }
      const share = baseShare + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
      balanceMap.get(pid)!.owedJpy += share;
    });
  });

  const balances = Array.from(balanceMap.values()).map((b) => ({
    ...b,
    netJpy: b.paidJpy - b.owedJpy,
  }));

  // Greedy minimal-transfers settlement solver
  const debtors = balances
    .filter((b) => b.netJpy < 0)
    .map((b) => ({ id: b.travelerId, name: b.name, remaining: -b.netJpy }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = balances
    .filter((b) => b.netJpy > 0)
    .map((b) => ({ id: b.travelerId, name: b.name, remaining: b.netJpy }))
    .sort((a, b) => b.remaining - a.remaining);

  const transfers: SettlementTransfer[] = [];
  let di = 0;
  let ci = 0;

  while (di < debtors.length && ci < creditors.length) {
    const debtor = debtors[di];
    const creditor = creditors[ci];
    const settled = Math.min(debtor.remaining, creditor.remaining);

    if (settled > 0) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amountJpy: settled,
      });
    }

    debtor.remaining -= settled;
    creditor.remaining -= settled;
    if (debtor.remaining === 0) di++;
    if (creditor.remaining === 0) ci++;
  }

  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    category: c.value,
    label: c.label,
    totalJpy: catTotals.get(c.value) ?? 0,
  })).filter((c) => c.totalJpy > 0);

  const perPersonAvgJpy =
    travelers.length > 0 ? Math.round(totalJpy / travelers.length) : totalJpy;

  return {
    totalJpy,
    perPersonAvgJpy,
    balances,
    transfers,
    byCategory,
  };
}

export interface TaxFreeBreakdown {
  taxIncludedJpy: number;
  taxFreeJpy: number;
  taxSavedJpy: number;
  taxIncludedHkd: number;
  taxFreeHkd: number;
  taxSavedHkd: number;
  meetsThreshold: boolean;
  shortfallTaxFreeJpy: number;
}

export function computeTaxFree(params: {
  inputJpy: number;
  inputIsTaxIncluded: boolean;
  taxRatePercent: 10 | 8;
  jpyToHkdRate: number;
}): TaxFreeBreakdown {
  const { inputJpy, inputIsTaxIncluded, taxRatePercent, jpyToHkdRate } = params;
  const safeAmount = Math.max(0, Number.isFinite(inputJpy) ? inputJpy : 0);
  const multiplier = 1 + taxRatePercent / 100;

  const taxIncludedJpy = inputIsTaxIncluded
    ? Math.round(safeAmount)
    : Math.round(safeAmount * multiplier);
  const taxFreeJpy = inputIsTaxIncluded
    ? Math.round(safeAmount / multiplier)
    : Math.round(safeAmount);
  const taxSavedJpy = Math.max(0, taxIncludedJpy - taxFreeJpy);

  // Japan tourist tax-free threshold: ¥5,000 excluding tax (¥5,500 at 10% / ¥5,400 at 8%)
  const minTaxFreeThreshold = 5000;
  const meetsThreshold = taxFreeJpy >= minTaxFreeThreshold;
  const shortfallTaxFreeJpy = meetsThreshold ? 0 : minTaxFreeThreshold - taxFreeJpy;

  return {
    taxIncludedJpy,
    taxFreeJpy,
    taxSavedJpy,
    taxIncludedHkd: taxIncludedJpy * jpyToHkdRate,
    taxFreeHkd: taxFreeJpy * jpyToHkdRate,
    taxSavedHkd: taxSavedJpy * jpyToHkdRate,
    meetsThreshold,
    shortfallTaxFreeJpy,
  };
}

export interface DailyBudgetRow {
  dayId: string;
  dayNumber: number;
  date: string;
  weekdayLabel: string;
  region: string;
  baseJpy: number;
  isCustomBase: boolean;
  carryInJpy: number;
  availableJpy: number;
  spentJpy: number;
  remainingJpy: number;
  expenseCount: number;
}

export interface BudgetRolloverSummary {
  isConfigured: boolean;
  totalTripBudgetJpy: number;
  allocatedDaysTotalJpy: number;
  unallocatedPoolJpy: number;
  totalInTripSpentJpy: number;
  remainingTripJpy: number;
  spentPct: number;
  ignoredOtherDateCount: number;
  ignoredOtherDateJpy: number;
  dayRows: DailyBudgetRow[];
}

/**
 * Computes day-by-day rollover budget strictly for in-trip days (cash spending).
 * Expenses dated outside trip days (e.g., pre-trip bookings) are intentionally ignored
 * from the cash budget rollover and surfaced only as a separate informational count.
 */
export function computeBudgetRollover(
  days: DayPlan[],
  expenses: ExpenseItem[],
  budget?: TripBudget
): BudgetRolloverSummary {
  const safeBudget: TripBudget = budget ?? {
    totalTripBudgetJpy: 0,
    defaultDailyBudgetJpy: 0,
    dailyOverridesJpy: {},
  };

  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const tripDateSet = new Set(sortedDays.map((d) => d.date));

  const spentByDate = new Map<string, { total: number; count: number }>();
  let ignoredOtherDateCount = 0;
  let ignoredOtherDateJpy = 0;

  for (const exp of expenses) {
    const amount = Math.max(0, Math.round(exp.amountJpy));
    if (!tripDateSet.has(exp.date)) {
      ignoredOtherDateCount += 1;
      ignoredOtherDateJpy += amount;
      continue;
    }
    const cur = spentByDate.get(exp.date) ?? { total: 0, count: 0 };
    cur.total += amount;
    cur.count += 1;
    spentByDate.set(exp.date, cur);
  }

  let runningCarryIn = 0;
  let allocatedDaysTotalJpy = 0;
  let totalInTripSpentJpy = 0;

  const dayRows: DailyBudgetRow[] = sortedDays.map((day, idx) => {
    const hasOverride = Object.prototype.hasOwnProperty.call(
      safeBudget.dailyOverridesJpy,
      day.date
    );
    const rawBase = hasOverride
      ? safeBudget.dailyOverridesJpy[day.date]
      : safeBudget.defaultDailyBudgetJpy;
    const baseJpy = Math.max(0, Math.round(rawBase || 0));

    const carryInJpy = idx === 0 ? 0 : runningCarryIn;
    const availableJpy = baseJpy + carryInJpy;
    const daySpend = spentByDate.get(day.date) ?? { total: 0, count: 0 };
    const remainingJpy = availableJpy - daySpend.total;

    allocatedDaysTotalJpy += baseJpy;
    totalInTripSpentJpy += daySpend.total;
    runningCarryIn = remainingJpy;

    return {
      dayId: day.id,
      dayNumber: day.dayNumber,
      date: day.date,
      weekdayLabel: day.weekdayLabel,
      region: day.region,
      baseJpy,
      isCustomBase: hasOverride,
      carryInJpy,
      availableJpy,
      spentJpy: daySpend.total,
      remainingJpy,
      expenseCount: daySpend.count,
    };
  });

  const configuredTotal = Math.max(0, Math.round(safeBudget.totalTripBudgetJpy || 0));
  const effectiveTotal = configuredTotal > 0 ? configuredTotal : allocatedDaysTotalJpy;
  const unallocatedPoolJpy = configuredTotal > 0 ? configuredTotal - allocatedDaysTotalJpy : 0;
  const remainingTripJpy = effectiveTotal - totalInTripSpentJpy;
  const isConfigured = effectiveTotal > 0 || allocatedDaysTotalJpy > 0;
  const spentPct =
    effectiveTotal > 0 ? Math.min(100, Math.max(0, Math.round((totalInTripSpentJpy / effectiveTotal) * 100))) : 0;

  return {
    isConfigured,
    totalTripBudgetJpy: effectiveTotal,
    allocatedDaysTotalJpy,
    unallocatedPoolJpy,
    totalInTripSpentJpy,
    remainingTripJpy,
    spentPct,
    ignoredOtherDateCount,
    ignoredOtherDateJpy,
    dayRows,
  };
}

export function formatJpy(amount: number): string {
  const rounded = Math.round(amount);
  return rounded < 0
    ? `-¥${Math.abs(rounded).toLocaleString()}`
    : `¥${rounded.toLocaleString()}`;
}

export function formatHkd(amount: number): string {
  const abs = Math.abs(amount).toLocaleString(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return amount < 0 ? `-HK$${abs}` : `HK$${abs}`;
}

export function formatSettlementReport(
  summary: SettlementSummary,
  rate: number,
  tripTitle: string
): string {
  const lines: string[] = [
    `【${tripTitle} · 公數結算單】`,
    `總支出：${formatJpy(summary.totalJpy)}（≈ ${formatHkd(summary.totalJpy * rate)}｜匯率 ${(rate * 100).toFixed(2)} 算）`,
    `人均：${formatJpy(summary.perPersonAvgJpy)}（≈ ${formatHkd(summary.perPersonAvgJpy * rate)}）`,
    '',
    '各人收支：',
  ];

  summary.balances.forEach((b) => {
    const sign = b.netJpy > 0 ? '+' : '';
    lines.push(
      `- ${b.name}：已墊 ${formatJpy(b.paidJpy)}｜應付 ${formatJpy(b.owedJpy)}｜淨額 ${sign}${formatJpy(b.netJpy)}`
    );
  });

  lines.push('');
  lines.push('結算轉帳：');
  if (summary.transfers.length === 0) {
    lines.push('- 已經平手，無需互相轉帳');
  } else {
    summary.transfers.forEach((tr) => {
      lines.push(
        `- ${tr.fromName} → ${tr.toName}：${formatJpy(tr.amountJpy)}（≈ ${formatHkd(tr.amountJpy * rate)}）`
      );
    });
  }

  return lines.join('\n');
}
