export type RuleStatus = 'pass' | 'warn' | 'fail'

export interface RuleResult {
  status: RuleStatus
  title: string
  message: string
  detail: string
  actionHint: string
}

export interface RuleConfig {
  gross_monthly_income?: number
  target_months?: number           // emergency fund
  savings_rate_target?: number     // %
  dti_threshold?: number           // %
  housing_ratio_threshold?: number // %
  credit_limit?: number
  credit_balance?: number
}

export interface RuleInput {
  monthlyNeeds: number
  monthlyWants: number
  monthlySavings: number
  totalMonthlySpend: number
  grossMonthlyIncome: number
  monthlyHousingCost: number
  totalDebtPayments: number
  liquidSavings: number
  creditBalance: number
  creditLimit: number
  mortgageBalance: number
  config: RuleConfig
}

// 50/30/20: needs ≤50%, wants ≤30%, savings ≥20%
export function evaluate5030_20(input: RuleInput): RuleResult {
  const { grossMonthlyIncome, monthlyNeeds, monthlyWants, monthlySavings } = input
  if (!grossMonthlyIncome) return { status: 'pass', title: '50/30/20 Rule', message: 'Set your income to enable this rule.', detail: '', actionHint: 'Add gross monthly income in Rules settings.' }

  const needsPct = (monthlyNeeds / grossMonthlyIncome) * 100
  const wantsPct = (monthlyWants / grossMonthlyIncome) * 100
  const savingsPct = (monthlySavings / grossMonthlyIncome) * 100

  const issues: string[] = []
  if (needsPct > 50) issues.push(`needs at ${needsPct.toFixed(0)}% (target ≤50%)`)
  if (wantsPct > 30) issues.push(`wants at ${wantsPct.toFixed(0)}% (target ≤30%)`)
  if (savingsPct < 20) issues.push(`savings at ${savingsPct.toFixed(0)}% (target ≥20%)`)

  const status = issues.length === 0 ? 'pass' : savingsPct < 10 ? 'fail' : 'warn'
  return {
    status,
    title: '50/30/20 Rule',
    message: status === 'pass' ? 'Your spending is well balanced.' : `Issues: ${issues.join(', ')}`,
    detail: `Needs ${needsPct.toFixed(0)}% · Wants ${wantsPct.toFixed(0)}% · Savings ${savingsPct.toFixed(0)}%`,
    actionHint: status !== 'pass' ? 'Review your Wants spending — dining out, subscriptions, and shopping are common culprits.' : '',
  }
}

// Emergency fund: liquid savings ≥ N months of expenses
export function evaluateEmergencyFund(input: RuleInput): RuleResult {
  const target = input.config.target_months ?? 3
  const monthlyExpenses = input.totalMonthlySpend || 1
  const monthsCovered = input.liquidSavings / monthlyExpenses
  const targetAmount = monthlyExpenses * target

  const status = monthsCovered >= target ? 'pass' : monthsCovered >= target / 2 ? 'warn' : 'fail'
  return {
    status,
    title: 'Emergency Fund',
    message: status === 'pass'
      ? `You have ${monthsCovered.toFixed(1)} months covered. ✓`
      : `You have ${monthsCovered.toFixed(1)} of ${target} months covered.`,
    detail: `Target: $${targetAmount.toLocaleString()} · Have: $${input.liquidSavings.toLocaleString()}`,
    actionHint: status !== 'pass' ? `Aim to save $${Math.round((targetAmount - input.liquidSavings) / 12).toLocaleString()}/month to reach your emergency fund target.` : '',
  }
}

// Housing ratio: housing cost ≤ 30% of gross income
export function evaluateHousingRatio(input: RuleInput): RuleResult {
  const threshold = input.config.housing_ratio_threshold ?? 30
  if (!input.grossMonthlyIncome) return { status: 'pass', title: 'Housing Ratio', message: 'Set income to enable.', detail: '', actionHint: '' }

  const ratio = (input.monthlyHousingCost / input.grossMonthlyIncome) * 100
  const status = ratio <= threshold ? 'pass' : ratio <= threshold + 5 ? 'warn' : 'fail'
  return {
    status,
    title: 'Housing Ratio',
    message: status === 'pass'
      ? `Housing is ${ratio.toFixed(0)}% of income. ✓`
      : `Housing is ${ratio.toFixed(0)}% of income (target ≤${threshold}%).`,
    detail: `Monthly housing: $${input.monthlyHousingCost.toLocaleString()} · Income: $${input.grossMonthlyIncome.toLocaleString()}`,
    actionHint: status !== 'pass' ? 'Consider increasing income or reducing housing costs at renewal.' : '',
  }
}

// Debt-to-income ratio: total debt payments ≤ 36% of gross income
export function evaluateDTI(input: RuleInput): RuleResult {
  const threshold = input.config.dti_threshold ?? 36
  if (!input.grossMonthlyIncome) return { status: 'pass', title: 'Debt-to-Income Ratio', message: 'Set income to enable.', detail: '', actionHint: '' }

  const dti = (input.totalDebtPayments / input.grossMonthlyIncome) * 100
  const status = dti <= threshold ? 'pass' : dti <= threshold + 5 ? 'warn' : 'fail'
  return {
    status,
    title: 'Debt-to-Income Ratio',
    message: status === 'pass'
      ? `DTI is ${dti.toFixed(0)}%. ✓`
      : `DTI is ${dti.toFixed(0)}% (target ≤${threshold}%).`,
    detail: `Monthly debt payments: $${input.totalDebtPayments.toLocaleString()}`,
    actionHint: status !== 'pass' ? 'Focus on paying down highest-interest debt first.' : '',
  }
}

// Savings rate: savings ≥ 20% of gross income
export function evaluateSavingsRate(input: RuleInput): RuleResult {
  const target = input.config.savings_rate_target ?? 20
  if (!input.grossMonthlyIncome) return { status: 'pass', title: 'Savings Rate', message: 'Set income to enable.', detail: '', actionHint: '' }

  const rate = (input.monthlySavings / input.grossMonthlyIncome) * 100
  const status = rate >= target ? 'pass' : rate >= target / 2 ? 'warn' : 'fail'
  return {
    status,
    title: 'Savings Rate',
    message: status === 'pass'
      ? `Saving ${rate.toFixed(0)}% of income. ✓`
      : `Saving ${rate.toFixed(0)}% (target ≥${target}%).`,
    detail: `Monthly savings: $${input.monthlySavings.toLocaleString()}`,
    actionHint: status !== 'pass' ? 'Try automating a transfer to TFSA or RRSP on payday.' : '',
  }
}

// Credit utilization ≤ 30%
export function evaluateCreditUtilization(input: RuleInput): RuleResult {
  if (!input.creditLimit) return { status: 'pass', title: 'Credit Utilization', message: 'No credit accounts connected.', detail: '', actionHint: '' }

  const util = (input.creditBalance / input.creditLimit) * 100
  const status = util <= 30 ? 'pass' : util <= 50 ? 'warn' : 'fail'
  return {
    status,
    title: 'Credit Utilization',
    message: status === 'pass'
      ? `Utilization at ${util.toFixed(0)}%. ✓`
      : `Utilization at ${util.toFixed(0)}% (target ≤30%).`,
    detail: `Balance: $${input.creditBalance.toLocaleString()} / Limit: $${input.creditLimit.toLocaleString()}`,
    actionHint: status !== 'pass' ? 'Pay down balances or request a limit increase to improve your credit score.' : '',
  }
}

// Mortgage prepayment: using annual allowance
export function evaluateMortgagePrepayment(input: RuleInput): RuleResult {
  if (!input.mortgageBalance) return { status: 'pass', title: 'Mortgage Prepayment', message: 'No mortgage connected.', detail: '', actionHint: '' }

  return {
    status: 'pass',
    title: 'Mortgage Prepayment',
    message: 'Tip: most Canadian mortgages allow 10–20% annual prepayment.',
    detail: `Outstanding balance: $${input.mortgageBalance.toLocaleString()}`,
    actionHint: 'Use the prepayment simulator on the Mortgage page to see how extra payments reduce your amortization.',
  }
}

export const RULE_EVALUATORS = {
  '50_30_20': evaluate5030_20,
  emergency_fund: evaluateEmergencyFund,
  housing_ratio: evaluateHousingRatio,
  dti_ratio: evaluateDTI,
  savings_rate: evaluateSavingsRate,
  credit_utilization: evaluateCreditUtilization,
  mortgage_prepayment: evaluateMortgagePrepayment,
} as const

export type RuleKey = keyof typeof RULE_EVALUATORS

export const RULE_META: Record<RuleKey, { label: string; description: string; icon: string }> = {
  '50_30_20': {
    label: '50/30/20 Rule',
    description: 'Spend 50% on needs, 30% on wants, save 20%',
    icon: '🥧',
  },
  emergency_fund: {
    label: 'Emergency Fund',
    description: 'Keep 3–6 months of expenses in liquid savings',
    icon: '🆘',
  },
  housing_ratio: {
    label: 'Housing Ratio',
    description: 'Keep housing costs under 30% of gross income',
    icon: '🏠',
  },
  dti_ratio: {
    label: 'Debt-to-Income',
    description: 'Keep total debt payments under 36% of income',
    icon: '📊',
  },
  savings_rate: {
    label: 'Savings Rate',
    description: 'Save at least 20% of your gross income',
    icon: '💰',
  },
  credit_utilization: {
    label: 'Credit Utilization',
    description: 'Keep credit card balances under 30% of your limit',
    icon: '💳',
  },
  mortgage_prepayment: {
    label: 'Mortgage Prepayment',
    description: 'Use your annual prepayment allowance to pay down faster',
    icon: '🏡',
  },
}
