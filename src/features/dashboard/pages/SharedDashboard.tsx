import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { startOfMonth, endOfMonth, format, eachDayOfInterval, parseISO, subMonths } from 'date-fns'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts'
import { useProfile, useHousehold, useHouseholdMembers } from '@/features/household/hooks/useHousehold'
import { useAccounts } from '@/features/accounts/hooks/useAccounts'
import { useTransactions, type TransactionWithJoins } from '@/features/transactions/hooks/useTransactions'
import { useBudgets, type BudgetWithProgress } from '@/features/budgets/hooks/useBudgets'
import { useRunningBalance, useSplits, type SplitWithDetails } from '@/features/splits/hooks/useSplits'
import { useRecurringBills, daysUntil, type RecurringBill } from '@/features/bills/hooks/useBills'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCurrency } from '@/lib/format'

const CHART_COLORS = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#f59e0b', '#94a3b8']

// ── Score computation ─────────────────────────────────────────────────────────

interface ScoreFactor {
  label: string
  detail: string
  score: number
  max: number
  icon: string
}

function computeHealthScore({
  budgets, totalSpend, lastMonthTotal, bills, pendingSplits,
}: {
  budgets: BudgetWithProgress[] | undefined
  totalSpend: number
  lastMonthTotal: number
  bills: RecurringBill[]
  pendingSplits: SplitWithDetails[] | undefined
}): { score: number; label: string; color: string; factors: ScoreFactor[] } {
  const factors: ScoreFactor[] = []

  // 1. Budget adherence (30 pts)
  const overCount  = budgets?.filter(b => b.status === 'over').length ?? 0
  const warnCount  = budgets?.filter(b => b.status === 'warn').length ?? 0
  let budgetScore  = budgets && budgets.length > 0
    ? Math.max(0, 30 - overCount * 10 - warnCount * 3)
    : 22 // neutral when no budgets set
  factors.push({
    label: 'Budgets',
    detail: overCount > 0 ? `${overCount} over limit` : warnCount > 0 ? `${warnCount} near limit` : budgets?.length ? 'All on track' : 'Not set up',
    score: budgetScore,
    max: 30,
    icon: '🎯',
  })

  // 2. Spending trend (25 pts)
  let trendScore = 18
  let trendDetail = 'Not enough data'
  if (lastMonthTotal > 0 && totalSpend > 0) {
    const delta = (totalSpend - lastMonthTotal) / lastMonthTotal
    if (delta < -0.05)      { trendScore = 25; trendDetail = `↓ ${Math.abs(delta * 100).toFixed(0)}% vs last month` }
    else if (delta <= 0.05) { trendScore = 20; trendDetail = 'Steady vs last month' }
    else if (delta <= 0.20) { trendScore = 14; trendDetail = `↑ ${(delta * 100).toFixed(0)}% vs last month` }
    else if (delta <= 0.50) { trendScore = 7;  trendDetail = `↑ ${(delta * 100).toFixed(0)}% vs last month` }
    else                    { trendScore = 3;  trendDetail = `↑ ${(delta * 100).toFixed(0)}% vs last month` }
  }
  factors.push({ label: 'Trend', detail: trendDetail, score: trendScore, max: 25, icon: '📈' })

  // 3. Fixed cost ratio (25 pts) — bills as % of total spend
  const totalBills = bills.reduce((s, b) => s + b.amount, 0)
  let billsScore = 20
  let billsDetail = 'No bills detected'
  if (totalBills > 0 && totalSpend > 0) {
    const ratio = totalBills / totalSpend
    if (ratio < 0.35)      { billsScore = 25; billsDetail = `${(ratio * 100).toFixed(0)}% fixed costs` }
    else if (ratio < 0.55) { billsScore = 20; billsDetail = `${(ratio * 100).toFixed(0)}% fixed costs` }
    else if (ratio < 0.75) { billsScore = 12; billsDetail = `${(ratio * 100).toFixed(0)}% fixed costs` }
    else                   { billsScore = 5;  billsDetail = `${(ratio * 100).toFixed(0)}% fixed costs` }
  }
  factors.push({ label: 'Fixed costs', detail: billsDetail, score: billsScore, max: 25, icon: '📅' })

  // 4. Splits settled (20 pts)
  const pendingCount = pendingSplits?.length ?? 0
  const splitsScore  = pendingCount === 0 ? 20 : pendingCount <= 2 ? 16 : pendingCount <= 5 ? 10 : 5
  const splitsDetail = pendingCount === 0 ? 'All settled' : `${pendingCount} pending`
  factors.push({ label: 'Splits', detail: splitsDetail, score: splitsScore, max: 20, icon: '🤝' })

  const score = factors.reduce((s, f) => s + f.score, 0)
  const label = score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 55 ? 'Fair' : score >= 40 ? 'Needs work' : 'At risk'
  const color = score >= 85 ? '#22c55e' : score >= 70 ? '#10b981' : score >= 55 ? '#f59e0b' : score >= 40 ? '#f97316' : '#ef4444'

  return { score, label, color, factors }
}

// ── Score gauge (SVG arc) ─────────────────────────────────────────────────────

function ScoreGauge({ score, label, color }: { score: number; label: string; color: string }) {
  const r = 58
  const circ = 2 * Math.PI * r
  const arc  = circ * 0.75        // 270° sweep
  const fill = arc * (score / 100)

  return (
    <svg width="152" height="152" viewBox="0 0 152 152" aria-label={`Financial health score: ${score}`}>
      {/* Track */}
      <circle
        cx="76" cy="76" r={r}
        fill="none"
        stroke="hsl(var(--muted))"
        strokeWidth="11"
        strokeDasharray={`${arc} ${circ}`}
        strokeLinecap="round"
        transform="rotate(135 76 76)"
      />
      {/* Filled arc */}
      <circle
        cx="76" cy="76" r={r}
        fill="none"
        stroke={color}
        strokeWidth="11"
        strokeDasharray={`${fill} ${circ}`}
        strokeLinecap="round"
        transform="rotate(135 76 76)"
        style={{ transition: 'stroke-dasharray 1s cubic-bezier(.4,0,.2,1)' }}
      />
      {/* Score number */}
      <text
        x="76" y="71"
        textAnchor="middle"
        dominantBaseline="middle"
        style={{ fontSize: 30, fontWeight: 700, fill: color, fontFamily: 'inherit' }}
      >
        {score}
      </text>
      {/* Label */}
      <text
        x="76" y="93"
        textAnchor="middle"
        style={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))', fontFamily: 'inherit', fontWeight: 500 }}
      >
        {label}
      </text>
    </svg>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildDailySpend(txs: TransactionWithJoins[] | undefined, startDate: string, now: Date) {
  const spendByDay: Record<string, number> = {}
  for (const tx of txs ?? []) {
    if (tx.amount > 0 && !tx.is_pending) {
      spendByDay[tx.date] = (spendByDay[tx.date] ?? 0) + tx.amount
    }
  }
  const days = eachDayOfInterval({ start: parseISO(startDate), end: now })
  return days.map(d => {
    const key = format(d, 'yyyy-MM-dd')
    return { label: format(d, 'd'), amount: spendByDay[key] ?? 0 }
  })
}

function buildCategoryData(txs: TransactionWithJoins[] | undefined) {
  const byCategory: Record<string, { name: string; icon: string | null; total: number }> = {}
  for (const tx of txs ?? []) {
    if (tx.amount > 0 && !tx.is_pending && tx.category) {
      const cat = tx.category
      if (!byCategory[cat.id]) byCategory[cat.id] = { name: cat.name, icon: cat.icon, total: 0 }
      byCategory[cat.id].total += tx.amount
    }
  }
  const sorted = Object.values(byCategory).sort((a, b) => b.total - a.total)
  const top = sorted.slice(0, 6)
  const otherTotal = sorted.slice(6).reduce((s, c) => s + c.total, 0)
  if (otherTotal > 0) top.push({ name: 'Other', icon: '📦', total: otherTotal })
  return top
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function SpendTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-background px-3 py-2 shadow-md text-xs">
      <span className="font-semibold">{formatCurrency(payload[0].value)}</span>
    </div>
  )
}

function useMonthRange() {
  const now = new Date()
  return {
    startDate:      format(startOfMonth(now),             'yyyy-MM-dd'),
    endDate:        format(endOfMonth(now),               'yyyy-MM-dd'),
    lastMonthStart: format(startOfMonth(subMonths(now, 1)), 'yyyy-MM-dd'),
    lastMonthEnd:   format(endOfMonth(subMonths(now, 1)),   'yyyy-MM-dd'),
    now,
  }
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export function SharedDashboard() {
  const { data: profile, isLoading: profileLoading } = useProfile()
  const { data: household } = useHousehold()
  const { data: members } = useHouseholdMembers()
  const { data: accounts, isLoading: accountsLoading } = useAccounts()
  const { data: budgets } = useBudgets()
  const { startDate, endDate, lastMonthStart, lastMonthEnd, now } = useMonthRange()
  const { data: monthTx, isLoading: txLoading } = useTransactions({ view: 'all', startDate, endDate })
  const { data: lastMonthTx } = useTransactions({ view: 'all', startDate: lastMonthStart, endDate: lastMonthEnd })
  const { data: pendingSplits } = useSplits('pending')
  const balance = useRunningBalance()
  const { bills, isLoading: billsLoading } = useRecurringBills()

  const partner = members?.find(m => m.id !== profile?.id)

  // ── Financials ────────────────────────────────────────────────
  const netWorth = accounts?.reduce((sum, acc) => {
    const bal = acc.current_balance ?? 0
    return acc.account_type === 'credit' || acc.account_type === 'loan'
      ? sum - Math.abs(bal)
      : sum + bal
  }, 0) ?? 0

  const expenses     = monthTx?.filter(tx => tx.amount > 0 && !tx.is_pending) ?? []
  const totalSpend   = expenses.reduce((s, tx) => s + tx.amount, 0)
  const jointSpend   = expenses.filter(tx => tx.tag === 'joint').reduce((s, tx) => s + tx.amount, 0)
  const mySpend      = expenses.filter(tx => tx.tag === 'individual' && tx.account?.owner_user_id === profile?.id).reduce((s, tx) => s + tx.amount, 0)
  const partnerSpend = expenses.filter(tx => tx.tag === 'individual' && tx.account?.owner_user_id === partner?.id).reduce((s, tx) => s + tx.amount, 0)
  const lastMonthTotal = (lastMonthTx ?? []).filter(tx => tx.amount > 0 && !tx.is_pending).reduce((s, tx) => s + tx.amount, 0)

  // ── Budget summary ────────────────────────────────────────────
  const totalBudget = budgets?.reduce((s, b) => s + b.monthly_amount, 0) ?? 0
  const budgetSpent = budgets?.reduce((s, b) => s + b.spent, 0) ?? 0
  const overBudgets = budgets?.filter(b => b.status === 'over') ?? []
  const warnBudgets = budgets?.filter(b => b.status === 'warn') ?? []
  const topConcern  = overBudgets[0] ?? warnBudgets[0]

  // ── Bills summary ─────────────────────────────────────────────
  const totalMonthlyBills = bills.reduce((s, b) => s + b.amount, 0)
  const dueSoonBills      = bills.filter(b => { const d = daysUntil(b.nextDate); return d >= 0 && d <= 7 })

  // ── Health score ──────────────────────────────────────────────
  const health = useMemo(() => computeHealthScore({
    budgets, totalSpend, lastMonthTotal, bills, pendingSplits,
  }), [budgets, totalSpend, lastMonthTotal, bills, pendingSplits])

  // ── Chart data ────────────────────────────────────────────────
  const dailyData     = buildDailySpend(monthTx, startDate, now)
  const categoryData  = buildCategoryData(monthTx)
  const topCategories = categoryData.slice(0, 6)

  if (profileLoading) {
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-52 w-full rounded-2xl" />
        <div className="grid grid-cols-3 gap-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    )
  }

  if (!profile?.household_id) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="text-5xl">🍞</div>
        <h2 className="text-xl font-semibold">Welcome to dough</h2>
        <p className="text-muted-foreground">Set up your household to start tracking finances together.</p>
        <Link to="/onboarding" className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground">
          Get started
        </Link>
      </div>
    )
  }

  const spendDelta = lastMonthTotal > 0 ? ((totalSpend - lastMonthTotal) / lastMonthTotal) * 100 : null

  return (
    <div className="space-y-4 p-4 pb-8">

      {/* ── Header ───────────────────────────────────────────── */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <p className="text-xs text-muted-foreground">{format(now, 'EEEE, MMM d')}</p>
          <h1 className="text-xl font-bold leading-tight">{household?.name ?? 'Our Household'}</h1>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Net worth</p>
          {accountsLoading
            ? <Skeleton className="h-6 w-24 ml-auto" />
            : <p className={`text-base font-bold ${netWorth < 0 ? 'text-destructive' : ''}`}>{formatCurrency(netWorth)}</p>
          }
        </div>
      </div>

      {/* ── Health score card ─────────────────────────────────── */}
      <Card className="overflow-hidden">
        <CardContent className="pt-5 pb-4">
          <div className="flex items-center gap-4">
            {/* Gauge */}
            <div className="shrink-0">
              <ScoreGauge score={health.score} label={health.label} color={health.color} />
            </div>

            {/* Factors */}
            <div className="flex-1 space-y-2.5 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Financial health</p>
              {health.factors.map(f => (
                <div key={f.label} className="space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium flex items-center gap-1">
                      {f.icon} {f.label}
                    </span>
                    <span className="text-[10px] text-muted-foreground tabular-nums">{f.score}/{f.max}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${(f.score / f.max) * 100}%`,
                        backgroundColor: f.score / f.max >= 0.8 ? '#22c55e' : f.score / f.max >= 0.5 ? '#f59e0b' : '#ef4444',
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground">{f.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Key stats ─────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          label="This month"
          value={txLoading ? null : formatCurrency(totalSpend)}
          sub={spendDelta !== null ? `${spendDelta > 0 ? '↑' : '↓'} ${Math.abs(spendDelta).toFixed(0)}%` : undefined}
          subColor={spendDelta !== null ? (spendDelta > 0 ? 'text-destructive' : 'text-emerald-500') : undefined}
          to="/transactions"
        />
        <StatCard
          label="Budget left"
          value={budgets && budgets.length > 0 ? formatCurrency(Math.max(0, totalBudget - budgetSpent)) : null}
          sub={budgets && budgets.length > 0 ? `of ${formatCurrency(totalBudget)}` : 'Not set'}
          to="/budgets"
        />
        <StatCard
          label="Bills/mo"
          value={billsLoading ? null : bills.length > 0 ? formatCurrency(totalMonthlyBills) : null}
          sub={bills.length > 0 ? `${bills.length} recurring` : 'None detected'}
          to="/bills"
        />
      </div>

      {/* ── Spending breakdown ─────────────────────────────────── */}
      {!txLoading && totalSpend > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">Spending breakdown</CardTitle>
              <Link to="/transactions" className="text-xs text-primary">See all</Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
              {mySpend > 0 && (
                <div className="h-full bg-blue-500 transition-all" style={{ width: `${(mySpend / totalSpend) * 100}%` }} />
              )}
              {jointSpend > 0 && (
                <div className="h-full bg-primary transition-all" style={{ width: `${(jointSpend / totalSpend) * 100}%` }} />
              )}
              {partnerSpend > 0 && (
                <div className="h-full bg-violet-500 transition-all" style={{ width: `${(partnerSpend / totalSpend) * 100}%` }} />
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              <LegendItem color="bg-blue-500" label={profile.display_name ?? 'You'} amount={mySpend} />
              <LegendItem color="bg-primary" label="Joint" amount={jointSpend} />
              {partner && <LegendItem color="bg-violet-500" label={partner.display_name ?? 'Partner'} amount={partnerSpend} />}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Budgets ───────────────────────────────────────────── */}
      {budgets && budgets.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">🎯 Budgets</CardTitle>
              <Link to="/budgets" className="text-xs text-primary">See all</Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{formatCurrency(budgetSpent)} spent</span>
                <span className={overBudgets.length > 0 ? 'text-destructive font-medium' : warnBudgets.length > 0 ? 'text-amber-500 font-medium' : 'text-muted-foreground'}>
                  {formatCurrency(totalBudget - budgetSpent)} left
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${overBudgets.length > 0 ? 'bg-destructive' : warnBudgets.length > 0 ? 'bg-amber-500' : 'bg-primary'}`}
                  style={{ width: `${totalBudget > 0 ? Math.min((budgetSpent / totalBudget) * 100, 100) : 0}%` }}
                />
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              {overBudgets.length > 0 && (
                <span className="rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                  {overBudgets.length} over
                </span>
              )}
              {warnBudgets.length > 0 && (
                <span className="rounded-full bg-amber-100 dark:bg-amber-950 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                  {warnBudgets.length} near limit
                </span>
              )}
              {!overBudgets.length && !warnBudgets.length && (
                <span className="rounded-full bg-emerald-100 dark:bg-emerald-950 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  All on track
                </span>
              )}
            </div>
            {topConcern && (
              <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2">
                <span>{topConcern.category.icon ?? '📦'}</span>
                <span className="flex-1 text-xs font-medium truncate">{topConcern.category.name}</span>
                <span className={`text-xs font-semibold tabular-nums shrink-0 ${topConcern.status === 'over' ? 'text-destructive' : 'text-amber-500'}`}>
                  {formatCurrency(topConcern.spent)} / {formatCurrency(topConcern.monthly_amount)}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Bills ─────────────────────────────────────────────── */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold">📅 Bills & Subscriptions</CardTitle>
            <Link to="/bills" className="text-xs text-primary">See all</Link>
          </div>
        </CardHeader>
        <CardContent>
          {billsLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : bills.length === 0 ? (
            <p className="text-xs text-muted-foreground">No recurring bills detected yet.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xl font-bold">{formatCurrency(totalMonthlyBills)}<span className="text-xs font-normal text-muted-foreground">/mo</span></p>
                  <p className="text-xs text-muted-foreground">{bills.length} recurring bills</p>
                </div>
                {dueSoonBills.length > 0 && (
                  <span className="rounded-full bg-amber-100 dark:bg-amber-950 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                    {dueSoonBills.length} due this week
                  </span>
                )}
              </div>
              {dueSoonBills.length > 0 && (
                <div className="divide-y rounded-lg border overflow-hidden">
                  {dueSoonBills.slice(0, 3).map(bill => (
                    <div key={bill.name} className="flex items-center gap-2.5 px-3 py-2">
                      <span className="text-sm">{bill.category.icon}</span>
                      <span className="flex-1 truncate text-xs font-medium">{bill.displayName}</span>
                      <span className="text-xs font-semibold tabular-nums">{formatCurrency(bill.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Splits ────────────────────────────────────────────── */}
      {partner && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">🤝 Splits</CardTitle>
              <Link to="/splits" className="text-xs text-primary">See all</Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-muted/50 px-3 py-2.5 text-center">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">You owe</p>
                <p className={`text-lg font-bold mt-0.5 ${balance.youOwe > 0 ? 'text-destructive' : ''}`}>
                  {formatCurrency(balance.youOwe)}
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 px-3 py-2.5 text-center">
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Owed to you</p>
                <p className={`text-lg font-bold mt-0.5 ${balance.theyOwe > 0 ? 'text-emerald-500' : ''}`}>
                  {formatCurrency(balance.theyOwe)}
                </p>
              </div>
            </div>
            {balance.net !== 0 && (
              <div className={`rounded-lg px-3 py-2 text-center text-xs font-medium ${
                balance.net > 0
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400'
                  : 'bg-destructive/10 text-destructive'
              }`}>
                {balance.net > 0
                  ? `${partner.display_name ?? 'Partner'} owes you ${formatCurrency(balance.net)}`
                  : `You owe ${partner.display_name ?? 'Partner'} ${formatCurrency(Math.abs(balance.net))}`}
              </div>
            )}
            {!pendingSplits?.length && (
              <p className="text-center text-xs text-muted-foreground">All splits settled</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── Daily spend chart ─────────────────────────────────── */}
      {!txLoading && dailyData.some(d => d.amount > 0) && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Daily spending — {format(now, 'MMMM')}</CardTitle>
          </CardHeader>
          <CardContent className="px-2">
            <ResponsiveContainer width="100%" height={130}>
              <AreaChart data={dailyData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  tickLine={false}
                  axisLine={false}
                  interval={Math.floor(dailyData.length / 5)}
                />
                <YAxis hide />
                <Tooltip content={<SpendTooltip />} cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }} />
                <Area
                  type="monotone"
                  dataKey="amount"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  fill="url(#spendGradient)"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* ── Category breakdown ────────────────────────────────── */}
      {!txLoading && categoryData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Spending by category</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <div className="shrink-0">
                <ResponsiveContainer width={110} height={110}>
                  <PieChart>
                    <Pie
                      data={topCategories}
                      dataKey="total"
                      innerRadius={32}
                      outerRadius={52}
                      paddingAngle={2}
                      startAngle={90}
                      endAngle={-270}
                    >
                      {topCategories.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="transparent" />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 space-y-2 min-w-0">
                {topCategories.map((cat, i) => (
                  <div key={cat.name} className="flex items-center gap-2">
                    <div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="flex-1 truncate text-xs">{cat.icon} {cat.name}</span>
                    <span className="text-xs font-medium tabular-nums shrink-0">{formatCurrency(cat.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── No accounts CTA ───────────────────────────────────── */}
      {!accountsLoading && (!accounts || accounts.length === 0) && (
        <Card>
          <CardContent className="pt-6 text-center space-y-3">
            <span className="text-3xl">🏦</span>
            <p className="font-medium">Connect your bank accounts</p>
            <p className="text-sm text-muted-foreground">Link your accounts to start tracking automatically.</p>
            <Link to="/connect-bank" className="block rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
              Connect accounts
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({
  label, value, sub, subColor, to,
}: {
  label: string
  value: string | null
  sub?: string
  subColor?: string
  to: string
}) {
  return (
    <Link to={to}>
      <Card className="h-full active:opacity-70 transition-opacity">
        <CardContent className="p-3">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground leading-tight">{label}</p>
          {value === null
            ? <Skeleton className="h-5 w-16 mt-1.5" />
            : <p className="text-base font-bold leading-tight mt-1">{value}</p>
          }
          {sub && <p className={`text-[10px] mt-0.5 ${subColor ?? 'text-muted-foreground'}`}>{sub}</p>}
        </CardContent>
      </Card>
    </Link>
  )
}

function LegendItem({ color, label, amount }: { color: string; label: string; amount: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className={`h-2.5 w-2.5 rounded-full shrink-0 ${color}`} />
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold">{formatCurrency(amount)}</span>
    </div>
  )
}
