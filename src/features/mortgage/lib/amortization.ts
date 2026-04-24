export type PaymentFrequency = 'monthly' | 'biweekly' | 'accelerated_biweekly' | 'weekly'

export interface MortgageParams {
  principal: number
  annualRate: number        // e.g. 0.0549 for 5.49%
  amortizationMonths: number
  frequency: PaymentFrequency
  startDate: string         // YYYY-MM-DD
}

export interface AmortizationRow {
  paymentNumber: number
  scheduledDate: string
  payment: number
  principalPortion: number
  interestPortion: number
  remainingBalance: number
}

export interface PrepaymentScenario {
  extraMonthly: number
  newPayoffMonths: number
  monthsSaved: number
  interestSaved: number
}

const PAYMENTS_PER_YEAR: Record<PaymentFrequency, number> = {
  monthly: 12,
  biweekly: 26,
  accelerated_biweekly: 26,
  weekly: 52,
}

// Canadian mortgage: semi-annual compounding
// Effective periodic rate = (1 + nominalRate/2)^(2/paymentsPerYear) - 1
export function effectivePeriodicRate(annualRate: number, frequency: PaymentFrequency): number {
  const n = PAYMENTS_PER_YEAR[frequency]
  return Math.pow(1 + annualRate / 2, 2 / n) - 1
}

export function calculatePayment(principal: number, annualRate: number, amortizationMonths: number, frequency: PaymentFrequency): number {
  const n = PAYMENTS_PER_YEAR[frequency]
  const totalPeriods = Math.round((amortizationMonths / 12) * n)
  const r = effectivePeriodicRate(annualRate, frequency)

  if (r === 0) return principal / totalPeriods

  // For accelerated biweekly: take monthly payment and divide by 2
  if (frequency === 'accelerated_biweekly') {
    const monthlyR = effectivePeriodicRate(annualRate, 'monthly')
    const monthlyPeriods = amortizationMonths
    const monthlyPayment = (principal * monthlyR * Math.pow(1 + monthlyR, monthlyPeriods)) /
      (Math.pow(1 + monthlyR, monthlyPeriods) - 1)
    return monthlyPayment / 2
  }

  return (principal * r * Math.pow(1 + r, totalPeriods)) / (Math.pow(1 + r, totalPeriods) - 1)
}

function addPeriods(date: Date, frequency: PaymentFrequency, count: number): Date {
  const d = new Date(date)
  if (frequency === 'monthly') {
    d.setMonth(d.getMonth() + count)
  } else if (frequency === 'biweekly' || frequency === 'accelerated_biweekly') {
    d.setDate(d.getDate() + count * 14)
  } else {
    d.setDate(d.getDate() + count * 7)
  }
  return d
}

export function generateSchedule(params: MortgageParams): AmortizationRow[] {
  const { principal, annualRate, amortizationMonths, frequency, startDate } = params
  const r = effectivePeriodicRate(annualRate, frequency)
  const payment = calculatePayment(principal, annualRate, amortizationMonths, frequency)
  const n = PAYMENTS_PER_YEAR[frequency]
  const totalPeriods = Math.round((amortizationMonths / 12) * n)

  const rows: AmortizationRow[] = []
  let balance = principal
  const start = new Date(startDate + 'T12:00:00')

  for (let i = 1; i <= totalPeriods && balance > 0.005; i++) {
    const interestPortion = Math.round(balance * r * 100) / 100
    const principalPortion = Math.min(Math.round((payment - interestPortion) * 100) / 100, balance)
    balance = Math.round((balance - principalPortion) * 100) / 100

    rows.push({
      paymentNumber: i,
      scheduledDate: addPeriods(start, frequency, i).toISOString().split('T')[0],
      payment: Math.round((interestPortion + principalPortion) * 100) / 100,
      principalPortion,
      interestPortion,
      remainingBalance: balance < 0 ? 0 : balance,
    })
  }

  return rows
}

export function prepaymentScenario(params: MortgageParams, extraMonthly: number): PrepaymentScenario {
  const baseSchedule = generateSchedule(params)
  const baseTotalInterest = baseSchedule.reduce((s, r) => s + r.interestPortion, 0)

  // Convert extra monthly to per-period
  const n = PAYMENTS_PER_YEAR[params.frequency]
  const extraPerPeriod = (extraMonthly * 12) / n

  const r = effectivePeriodicRate(params.annualRate, params.frequency)
  const basePayment = calculatePayment(params.principal, params.annualRate, params.amortizationMonths, params.frequency)
  const newPayment = basePayment + extraPerPeriod

  let balance = params.principal
  let periods = 0
  let totalInterest = 0

  while (balance > 0.005 && periods < 10000) {
    const interestPortion = Math.round(balance * r * 100) / 100
    const principalPortion = Math.min(Math.round((newPayment - interestPortion) * 100) / 100, balance)
    balance = Math.round((balance - principalPortion) * 100) / 100
    totalInterest += interestPortion
    periods++
  }

  const newPayoffMonths = Math.round((periods / n) * 12)
  const monthsSaved = params.amortizationMonths - newPayoffMonths

  return {
    extraMonthly,
    newPayoffMonths,
    monthsSaved: Math.max(0, monthsSaved),
    interestSaved: Math.max(0, Math.round((baseTotalInterest - totalInterest) * 100) / 100),
  }
}

export function currentPosition(schedule: AmortizationRow[], today: string): {
  paidPayments: number
  totalPayments: number
  principalPaid: number
  interestPaid: number
  percentComplete: number
} {
  const paid = schedule.filter(r => r.scheduledDate <= today)
  const principalPaid = paid.reduce((s, r) => s + r.principalPortion, 0)
  const interestPaid = paid.reduce((s, r) => s + r.interestPortion, 0)
  return {
    paidPayments: paid.length,
    totalPayments: schedule.length,
    principalPaid: Math.round(principalPaid * 100) / 100,
    interestPaid: Math.round(interestPaid * 100) / 100,
    percentComplete: Math.round((paid.length / schedule.length) * 1000) / 10,
  }
}
