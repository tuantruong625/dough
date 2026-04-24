import { useMemo, useRef } from 'react'
import { format, getDaysInMonth } from 'date-fns'
import { PieChart, Pie, Cell } from 'recharts'
import { formatCurrency } from '@/lib/format'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useRecurringBills, daysUntil, type RecurringBill } from '@/features/bills/hooks/useBills'

// ── Sub-components ────────────────────────────────────────────────────────────

function DueDateLabel({ days, dateStr }: { days: number; dateStr: string }) {
  if (days < 0)  return <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">Paid</span>
  if (days === 0) return <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">Today</span>
  if (days === 1) return <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">Tomorrow</span>
  if (days <= 7)  return <span className="rounded-full bg-amber-100 dark:bg-amber-950 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">In {days} days</span>
  return <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">{format(new Date(dateStr + 'T00:00:00'), 'MMM d')}</span>
}

function BillRow({ bill }: { bill: RecurringBill }) {
  const days = daysUntil(bill.nextDate)
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
        style={{ backgroundColor: `${bill.category.color}20` }}
      >
        {bill.category.icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{bill.displayName}</p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="text-xs text-muted-foreground">{bill.category.label}</span>
          <span className="text-muted-foreground text-xs">·</span>
          <DueDateLabel days={days} dateStr={bill.nextDate} />
        </div>
      </div>
      <span className="text-sm font-semibold tabular-nums">{formatCurrency(bill.amount)}</span>
    </div>
  )
}

// ── Calendar strip ────────────────────────────────────────────────────────────

function CalendarStrip({ bills }: { bills: RecurringBill[] }) {
  const today = new Date()
  const daysInMonth = getDaysInMonth(today)
  const todayNum = today.getDate()
  const scrollRef = useRef<HTMLDivElement>(null)

  const billsByDay = new Map<number, RecurringBill[]>()
  for (const bill of bills) {
    const d = parseInt(bill.nextDate.slice(8, 10), 10)
    if (bill.nextDate.slice(0, 7) === format(today, 'yyyy-MM')) {
      if (!billsByDay.has(d)) billsByDay.set(d, [])
      billsByDay.get(d)!.push(bill)
    }
  }

  return (
    <div ref={scrollRef} className="flex gap-1.5 overflow-x-auto pb-1 px-4 scrollbar-hide snap-x">
      {Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1
        const isToday = day === todayNum
        const isPast = day < todayNum
        const dayBills = billsByDay.get(day) ?? []
        const hasBill = dayBills.length > 0

        return (
          <div
            key={day}
            className={`flex shrink-0 snap-start flex-col items-center gap-1 rounded-xl px-1.5 py-2 w-10 ${
              isToday ? 'bg-primary/10' : ''
            }`}
          >
            <span className={`text-[10px] font-medium ${
              isToday ? 'text-primary' : isPast ? 'text-muted-foreground/40' : 'text-muted-foreground'
            }`}>
              {day}
            </span>
            {hasBill ? (
              <div className="flex flex-col items-center gap-0.5">
                {dayBills.slice(0, 2).map((b, j) => (
                  <div
                    key={j}
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: b.category.color }}
                  />
                ))}
              </div>
            ) : (
              <div className="h-1.5 w-1.5" />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function BillsPage() {
  const now = new Date()
  const { bills, isLoading } = useRecurringBills()

  const totalMonthly = bills.reduce((s, b) => s + b.amount, 0)

  // Category donut data
  const byCategory = useMemo(() => {
    const map = new Map<string, { label: string; icon: string; color: string; total: number }>()
    for (const b of bills) {
      const key = b.category.label
      if (!map.has(key)) map.set(key, { ...b.category, total: 0 })
      map.get(key)!.total += b.amount
    }
    return [...map.values()].sort((a, b) => b.total - a.total)
  }, [bills])

  const dueSoon  = bills.filter(b => { const d = daysUntil(b.nextDate); return d >= 0 && d <= 7 })
  const thisMonth = bills.filter(b => { const d = daysUntil(b.nextDate); return d > 7 && d <= 31 })
  const upcoming  = bills.filter(b => daysUntil(b.nextDate) > 31)

  if (isLoading) {
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (bills.length === 0) {
    return (
      <div className="flex flex-col">
        <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 pt-4 pb-3">
          <h1 className="text-xl font-bold">Bills & Subscriptions</h1>
          <p className="text-xs text-muted-foreground">{format(now, 'MMMM yyyy')}</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-4 p-8 text-center py-20">
          <span className="text-5xl">📅</span>
          <p className="font-semibold text-lg">No recurring bills detected</p>
          <p className="text-sm text-muted-foreground px-4">
            Connect your bank accounts and sync transactions. Bills that repeat monthly will appear here automatically.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col pb-8">
      {/* ── Sticky header ──────────────────────────────────────── */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Bills & Subscriptions</h1>
            <p className="text-xs text-muted-foreground">{format(now, 'MMMM yyyy')}</p>
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">{formatCurrency(totalMonthly)}</p>
            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">/month</p>
          </div>
        </div>
      </div>

      <div className="space-y-5 pt-4">
        {/* ── Summary card ───────────────────────────────────────── */}
        {byCategory.length > 0 && (
          <div className="px-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Monthly commitment</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4">
                  <div className="shrink-0">
                    <PieChart width={100} height={100}>
                      <Pie
                        data={byCategory}
                        dataKey="total"
                        innerRadius={30}
                        outerRadius={48}
                        paddingAngle={2}
                        startAngle={90}
                        endAngle={-270}
                      >
                        {byCategory.map((c, i) => (
                          <Cell key={i} fill={c.color} stroke="transparent" />
                        ))}
                      </Pie>
                    </PieChart>
                  </div>
                  <div className="flex-1 space-y-1.5 min-w-0">
                    {byCategory.map(c => (
                      <div key={c.label} className="flex items-center gap-2">
                        <div className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                        <span className="flex-1 truncate text-xs">{c.icon} {c.label}</span>
                        <span className="text-xs font-medium tabular-nums shrink-0">{formatCurrency(c.total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ── Calendar strip ─────────────────────────────────────── */}
        <div className="space-y-2">
          <p className="px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Due this month
          </p>
          <CalendarStrip bills={bills} />
        </div>

        {/* ── Due soon ───────────────────────────────────────────── */}
        {dueSoon.length > 0 && (
          <div>
            <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Due soon
            </p>
            <div className="divide-y rounded-none border-y bg-card">
              {dueSoon.map(bill => <BillRow key={bill.name} bill={bill} />)}
            </div>
          </div>
        )}

        {/* ── This month ─────────────────────────────────────────── */}
        {thisMonth.length > 0 && (
          <div>
            <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Later this month
            </p>
            <div className="divide-y rounded-none border-y bg-card">
              {thisMonth.map(bill => <BillRow key={bill.name} bill={bill} />)}
            </div>
          </div>
        )}

        {/* ── Upcoming ───────────────────────────────────────────── */}
        {upcoming.length > 0 && (
          <div>
            <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Next month
            </p>
            <div className="divide-y rounded-none border-y bg-card">
              {upcoming.map(bill => <BillRow key={bill.name} bill={bill} />)}
            </div>
          </div>
        )}

        <p className="text-xs text-center text-muted-foreground px-4">
          Detected from transactions over the last 3 months
        </p>
      </div>
    </div>
  )
}
