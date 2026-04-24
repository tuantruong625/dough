import { useState, useMemo } from 'react'
import { format, subMonths, addMonths, getDaysInMonth, startOfYear } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from 'recharts'
import { useMonthlyReport, useYearlyReport, type ReportTransaction } from '../hooks/useReportData'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PieChart, Pie } from 'recharts'
import { formatCurrency } from '@/lib/format'

// ── Design tokens ─────────────────────────────────────────────────────────────
const CHART_COLORS = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ef4444', '#f59e0b', '#94a3b8']
const MONTH_LABELS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

// ── Health score ──────────────────────────────────────────────────────────────
interface ScoreFactor { label: string; value: string; pct: number; pts: number; maxPts: number }
interface HealthScore  { score: number; grade: 'A'|'B'|'C'|'D'|'F'; headline: string; color: string; factors: ScoreFactor[] }

function computeHealthScore(spent: number, income: number, txs: ReportTransaction[]): HealthScore | null {
  if (spent === 0 && income === 0) return null

  const factors: ScoreFactor[] = []
  let total = 0

  if (income > 0) {
    // Savings rate — target ≥ 20 %
    const savingsRate  = Math.max((income - spent) / income, 0)
    const savingsPts   = Math.min(savingsRate / 0.20, 1) * 45
    total += savingsPts
    factors.push({
      label: 'Savings rate',
      value: `${Math.round(savingsRate * 100)}%`,
      pct: Math.min(savingsRate / 0.20, 1) * 100,
      pts: savingsPts, maxPts: 45,
    })

    // Spending ratio — score falls linearly from 100% at ≤70% spend to 0% at 100%+ spend
    const spendRatio  = spent / income
    const spendPts    = Math.max(0, 1 - Math.max(spendRatio - 0.70, 0) / 0.30) * 35
    total += spendPts
    factors.push({
      label: 'Spending ratio',
      value: `${Math.round(spendRatio * 100)}%`,
      pct: Math.max(0, 1 - Math.max(spendRatio - 0.70, 0) / 0.30) * 100,
      pts: spendPts, maxPts: 35,
    })
  } else {
    total += 40 // neutral when income not tracked
  }

  // Category balance — how close to the 50/30/20 model
  const categorised = txs.filter(tx => tx.amount > 0 && !tx.is_pending && tx.category?.budget_group)
  const catTotal = categorised.reduce((s, tx) => s + tx.amount, 0)
  if (catTotal > 0) {
    const needs   = categorised.filter(tx => tx.category!.budget_group === 'need').reduce((s, tx) => s + tx.amount, 0)
    const wants   = categorised.filter(tx => tx.category!.budget_group === 'want').reduce((s, tx) => s + tx.amount, 0)
    const savings = categorised.filter(tx => tx.category!.budget_group === 'savings').reduce((s, tx) => s + tx.amount, 0)
    const needPct = needs / catTotal, wantPct = wants / catTotal, savePct = savings / catTotal
    // Penalise distance from 50/30/20
    const dist  = Math.abs(needPct - 0.50) + Math.abs(wantPct - 0.30) + Math.abs(savePct - 0.20)
    const balPts = Math.max(0, 1 - dist) * 20
    total += balPts
    factors.push({
      label: '50/30/20 balance',
      value: `${Math.round(needPct*100)}/${Math.round(wantPct*100)}/${Math.round(savePct*100)}`,
      pct: Math.max(0, 1 - dist) * 100,
      pts: balPts, maxPts: 20,
    })
  } else {
    total += 10
  }

  const score = Math.round(Math.min(total, 100))
  const grade: HealthScore['grade'] = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'F'
  const color = score >= 80 ? '#22c55e' : score >= 65 ? '#84cc16' : score >= 50 ? '#f59e0b' : score >= 35 ? '#f97316' : '#ef4444'
  const headline =
    score >= 85 ? 'Outstanding month — keep it up 🏆' :
    score >= 70 ? 'Strong financial month 💪' :
    score >= 55 ? "You're on the right track 📈" :
    score >= 40 ? 'Room to grow — small wins count 🎯' :
                  "Tough month — let's look at the data 💡"

  return { score, grade, headline, color, factors }
}

// ── SVG ring gauge ────────────────────────────────────────────────────────────
function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 38, stroke = 9
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - score / 100)
  return (
    <svg width={96} height={96} viewBox="0 0 96 96">
      <circle cx={48} cy={48} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-muted/20" />
      <circle
        cx={48} cy={48} r={r} fill="none"
        stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={circ} strokeDashoffset={offset}
        transform="rotate(-90 48 48)"
        style={{ transition: 'stroke-dashoffset 0.6s ease' }}
      />
    </svg>
  )
}

// ── Shared helpers ────────────────────────────────────────────────────────────
function deriveStats(txs: ReportTransaction[]) {
  const expenses = txs.filter(tx => tx.amount > 0 && !tx.is_pending)
  const income   = txs.filter(tx => tx.amount < 0 && !tx.is_pending)
  const spent    = expenses.reduce((s, tx) => s + tx.amount, 0)
  const earned   = Math.abs(income.reduce((s, tx) => s + tx.amount, 0))
  const saved    = earned - spent

  const byCategory: Record<string, { name: string; icon: string|null; color: string|null; total: number }> = {}
  for (const tx of expenses) {
    if (!tx.category) continue
    const { id, name, icon, color } = tx.category
    if (!byCategory[id]) byCategory[id] = { name, icon, color, total: 0 }
    byCategory[id].total += tx.amount
  }
  const categories = Object.values(byCategory).sort((a, b) => b.total - a.total)

  return { spent, earned, saved, categories, expenses, income: earned }
}

function StatCard({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: 'green'|'red' }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl bg-muted/40 p-3">
      <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className={`text-base font-bold tabular-nums leading-tight ${highlight === 'green' ? 'text-green-600 dark:text-green-400' : highlight === 'red' ? 'text-destructive' : ''}`}>
        {value}
      </span>
      {sub && <span className="text-[10px] text-muted-foreground">{sub}</span>}
    </div>
  )
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function SpendTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-background px-2.5 py-1.5 shadow-md text-xs">
      <p className="text-muted-foreground mb-0.5">{label}</p>
      <p className="font-semibold">{formatCurrency(payload[0].value)}</p>
    </div>
  )
}

function CategoryDonut({ categories }: { categories: { name: string; icon: string|null; total: number }[] }) {
  const top = categories.slice(0, 6)
  const otherTotal = categories.slice(6).reduce((s, c) => s + c.total, 0)
  const data = otherTotal > 0 ? [...top, { name: 'Other', icon: '📦', total: otherTotal }] : top
  if (data.length === 0) return null
  return (
    <div className="flex items-center gap-4">
      <div className="shrink-0">
        <PieChart width={100} height={100}>
          <Pie data={data} dataKey="total" innerRadius={30} outerRadius={48} paddingAngle={2} startAngle={90} endAngle={-270}>
            {data.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="transparent" />)}
          </Pie>
        </PieChart>
      </div>
      <div className="flex-1 space-y-1.5 min-w-0">
        {data.map((cat, i) => (
          <div key={cat.name} className="flex items-center gap-2">
            <div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="flex-1 truncate text-xs">{cat.icon} {cat.name}</span>
            <span className="text-xs font-medium tabular-nums shrink-0">{formatCurrency(cat.total)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Health score card ─────────────────────────────────────────────────────────
function HealthScoreCard({ hs }: { hs: HealthScore }) {
  return (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-center gap-4 mb-4">
          <div className="relative shrink-0">
            <ScoreRing score={hs.score} color={hs.color} />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold tabular-nums leading-none" style={{ color: hs.color }}>{hs.score}</span>
              <span className="text-[10px] font-bold text-muted-foreground">{hs.grade}</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug">{hs.headline}</p>
            <p className="text-xs text-muted-foreground mt-1">Financial health score</p>
          </div>
        </div>

        {/* Factor bars */}
        <div className="space-y-2.5">
          {hs.factors.map(f => (
            <div key={f.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{f.label}</span>
                <span className="font-medium">{f.value}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${f.pct}%`, backgroundColor: f.pct >= 70 ? '#22c55e' : f.pct >= 40 ? '#f59e0b' : '#ef4444' }}
                />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ── Monthly view ──────────────────────────────────────────────────────────────
function MonthlyView({ year, month, onMonthChange }: { year: number; month: number; onMonthChange: (y: number, m: number) => void }) {
  const { data: txs, isLoading } = useMonthlyReport(year, month)
  const now = new Date()
  const isCurrentOrFuture = year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1)

  const { spent, earned, saved, categories } = useMemo(() => deriveStats(txs ?? []), [txs])
  const hs = useMemo(() => txs ? computeHealthScore(spent, earned, txs) : null, [txs, spent, earned])

  // Daily spend for area chart
  const dailyData = useMemo(() => {
    const spendByDay: Record<number, number> = {}
    for (const tx of txs ?? []) {
      if (tx.amount > 0 && !tx.is_pending) {
        const d = parseInt(tx.date.slice(8, 10))
        spendByDay[d] = (spendByDay[d] ?? 0) + tx.amount
      }
    }
    const days = Math.min(getDaysInMonth(new Date(year, month - 1)), year === now.getFullYear() && month === now.getMonth() + 1 ? now.getDate() : 31)
    return Array.from({ length: days }, (_, i) => ({ label: String(i + 1), amount: spendByDay[i + 1] ?? 0 }))
  }, [txs, year, month, now])

  function prev() {
    const d = subMonths(new Date(year, month - 1), 1)
    onMonthChange(d.getFullYear(), d.getMonth() + 1)
  }
  function next() {
    const d = addMonths(new Date(year, month - 1), 1)
    onMonthChange(d.getFullYear(), d.getMonth() + 1)
  }

  return (
    <div className="space-y-4">
      {/* Month navigator */}
      <div className="flex items-center justify-between px-4">
        <button onClick={prev} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted transition-colors">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-semibold">{format(new Date(year, month - 1), 'MMMM yyyy')}</span>
        <button onClick={next} disabled={isCurrentOrFuture} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted transition-colors disabled:opacity-30">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3 px-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-4 px-4">
          {/* Health score */}
          {hs && <HealthScoreCard hs={hs} />}

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Spent" value={formatCurrency(spent)} />
            <StatCard label="Income" value={formatCurrency(earned)} highlight={earned > 0 ? 'green' : undefined} sub={earned === 0 ? 'not tracked' : undefined} />
            <StatCard
              label="Net"
              value={formatCurrency(Math.abs(saved))}
              highlight={saved >= 0 ? 'green' : 'red'}
              sub={saved >= 0 ? 'saved' : 'over'}
            />
          </div>

          {/* Daily spend chart */}
          {dailyData.some(d => d.amount > 0) && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Daily spending</CardTitle>
              </CardHeader>
              <CardContent className="px-2">
                <ResponsiveContainer width="100%" height={130}>
                  <AreaChart data={dailyData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} interval={Math.floor(dailyData.length / 5)} />
                    <YAxis hide />
                    <Tooltip content={<SpendTooltip />} cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 1 }} />
                    <Area type="monotone" dataKey="amount" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#mg)" dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Category breakdown */}
          {categories.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Spending by category</CardTitle>
              </CardHeader>
              <CardContent>
                <CategoryDonut categories={categories} />
              </CardContent>
            </Card>
          )}

          {txs?.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <span className="text-4xl">📭</span>
              <p className="font-medium">No transactions</p>
              <p className="text-sm text-muted-foreground">Nothing recorded for this month.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Yearly view ───────────────────────────────────────────────────────────────
function YearlyView({ year, onYearChange, onDrillMonth }: { year: number; onYearChange: (y: number) => void; onDrillMonth: (y: number, m: number) => void }) {
  const { data: txs, isLoading } = useYearlyReport(year)
  const now = new Date()

  const { spent, earned, saved, categories } = useMemo(() => deriveStats(txs ?? []), [txs])
  const hs = useMemo(() => txs ? computeHealthScore(spent, earned, txs) : null, [txs, spent, earned])

  // Monthly bar chart data
  const monthlyData = useMemo(() => {
    return MONTH_LABELS.map((label, i) => {
      const m = i + 1
      const monthTxs = (txs ?? []).filter(tx => parseInt(tx.date.slice(5, 7)) === m)
      const s = monthTxs.filter(tx => tx.amount > 0 && !tx.is_pending).reduce((acc, tx) => acc + tx.amount, 0)
      const inc = Math.abs(monthTxs.filter(tx => tx.amount < 0).reduce((acc, tx) => acc + tx.amount, 0))
      return { label, month: m, spent: s, income: inc }
    })
  }, [txs])

  // Month-by-month summary rows
  const monthRows = useMemo(() => {
    return monthlyData
      .filter(m => m.spent > 0 || m.income > 0 || (year < now.getFullYear()) || (year === now.getFullYear() && m.month <= now.getMonth() + 1))
      .map(m => ({ ...m, isFuture: year === now.getFullYear() && m.month > now.getMonth() + 1 }))
      .filter(m => !m.isFuture)
  }, [monthlyData, year, now])

  return (
    <div className="space-y-4">
      {/* Year navigator */}
      <div className="flex items-center justify-between px-4">
        <button onClick={() => onYearChange(year - 1)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted transition-colors">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-semibold">{year}</span>
        <button onClick={() => onYearChange(year + 1)} disabled={year >= now.getFullYear()} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted transition-colors disabled:opacity-30">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3 px-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : (
        <div className="space-y-4 px-4">
          {/* Health score */}
          {hs && <HealthScoreCard hs={hs} />}

          {/* Stats */}
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Total spent" value={formatCurrency(spent)} />
            <StatCard label="Total income" value={formatCurrency(earned)} highlight={earned > 0 ? 'green' : undefined} sub={earned === 0 ? 'not tracked' : undefined} />
            <StatCard
              label="Total saved"
              value={formatCurrency(Math.abs(saved))}
              highlight={saved >= 0 ? 'green' : 'red'}
              sub={saved >= 0 ? 'saved' : 'over'}
            />
          </div>

          {/* Monthly bar chart */}
          {monthlyData.some(m => m.spent > 0) && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Month by month</CardTitle>
              </CardHeader>
              <CardContent className="px-1">
                <ResponsiveContainer width="100%" height={140}>
                  <BarChart data={monthlyData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                    <YAxis hide />
                    <Tooltip content={<SpendTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }} />
                    <Bar dataKey="spent" radius={[4, 4, 0, 0]}>
                      {monthlyData.map((m, i) => (
                        <Cell
                          key={i}
                          fill={year === now.getFullYear() && m.month === now.getMonth() + 1 ? 'hsl(var(--primary))' : 'hsl(var(--primary) / 0.4)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Category breakdown */}
          {categories.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Spending by category</CardTitle>
              </CardHeader>
              <CardContent>
                <CategoryDonut categories={categories} />
              </CardContent>
            </Card>
          )}

          {/* Monthly statement rows */}
          {monthRows.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Monthly breakdown</p>
              <div className="divide-y rounded-xl border bg-card overflow-hidden">
                {monthRows.map(m => {
                  const net = m.income - m.spent
                  return (
                    <button
                      key={m.month}
                      onClick={() => onDrillMonth(year, m.month)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{format(new Date(year, m.month - 1), 'MMMM')}</p>
                        <p className="text-xs text-muted-foreground">
                          {m.income > 0 ? `${formatCurrency(m.income)} income · ` : ''}{formatCurrency(m.spent)} spent
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {m.income > 0 ? (
                          <p className={`text-sm font-semibold ${net >= 0 ? 'text-green-600 dark:text-green-400' : 'text-destructive'}`}>
                            {net >= 0 ? '+' : ''}{formatCurrency(net)}
                          </p>
                        ) : (
                          <p className="text-sm font-semibold">{formatCurrency(m.spent)}</p>
                        )}
                        <p className="text-[10px] text-muted-foreground">{net >= 0 && m.income > 0 ? 'saved' : m.income > 0 ? 'over' : 'spent'}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {spent === 0 && earned === 0 && (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <span className="text-4xl">📊</span>
              <p className="font-medium">No data for {year}</p>
              <p className="text-sm text-muted-foreground">Connect your accounts to start building your financial history.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────
type TabView = 'monthly' | 'yearly'

export function ReportsPage() {
  const now = new Date()
  const [tab, setTab]   = useState<TabView>('monthly')
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)

  function drillIntoMonth(y: number, m: number) {
    setYear(y)
    setMonth(m)
    setTab('monthly')
  }

  return (
    <div className="flex flex-col pb-8">
      {/* Sticky header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 pt-4 pb-3 space-y-3">
        <h1 className="text-xl font-bold">History</h1>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(['monthly', 'yearly'] as TabView[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                tab === t ? 'bg-background shadow-sm' : 'text-muted-foreground'
              }`}
            >
              {t === 'monthly' ? 'Monthly recap' : 'Annual statement'}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-4">
        {tab === 'monthly' ? (
          <MonthlyView
            year={year}
            month={month}
            onMonthChange={(y, m) => { setYear(y); setMonth(m) }}
          />
        ) : (
          <YearlyView
            year={year}
            onYearChange={setYear}
            onDrillMonth={drillIntoMonth}
          />
        )}
      </div>
    </div>
  )
}
