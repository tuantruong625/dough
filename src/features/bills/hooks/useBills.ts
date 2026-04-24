import { useMemo } from 'react'
import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns'
import { useTransactions } from '@/features/transactions/hooks/useTransactions'

export interface BillCategory {
  label: string
  icon: string
  color: string
}

export interface RecurringBill {
  name: string
  displayName: string
  amount: number
  dayOfMonth: number
  occurrences: number
  nextDate: string
  category: BillCategory
}

export function inferCategory(name: string): BillCategory {
  const n = name.toLowerCase()
  if (/netflix|spotify|disney|hulu|apple.*tv|paramount|peacock|youtube.*premium|crunchyroll|prime.*video/i.test(n))
    return { label: 'Streaming', icon: '📺', color: '#2563eb' }
  if (/rogers|bell |telus|fido|koodo|virgin mobile|public mobile|freedom mobile/i.test(n))
    return { label: 'Phone', icon: '📱', color: '#0d9488' }
  if (/internet|fibre|shaw|cogeco|start\.ca/i.test(n))
    return { label: 'Internet', icon: '🌐', color: '#06b6d4' }
  if (/hydro|enbridge|atco|fortis|nova gas|electric|utility|utilities/i.test(n))
    return { label: 'Utilities', icon: '⚡', color: '#f59e0b' }
  if (/mortgage|rent|strata|condo fee|hoa|lease|property/i.test(n))
    return { label: 'Housing', icon: '🏠', color: '#6366f1' }
  if (/insurance|intact|aviva|sunlife|manulife|great.west|desjardins/i.test(n))
    return { label: 'Insurance', icon: '🛡️', color: '#8b5cf6' }
  if (/gym|equinox|goodlife|planet fitness|crossfit|peloton|strava|apple.*fitness/i.test(n))
    return { label: 'Fitness', icon: '💪', color: '#16a34a' }
  if (/adobe|microsoft|google.*workspace|dropbox|icloud|github|notion|slack|zoom|1password/i.test(n))
    return { label: 'Software', icon: '💻', color: '#7c3aed' }
  if (/donation|patreon|charity|church|mosque|temple/i.test(n))
    return { label: 'Giving', icon: '🤝', color: '#059669' }
  return { label: 'Other', icon: '🔄', color: '#94a3b8' }
}

export function detectRecurring(
  txs: { merchant_name: string | null; description: string | null; amount: number; date: string }[]
): RecurringBill[] {
  const groups = new Map<string, { amount: number; date: string }[]>()

  for (const tx of txs) {
    if (tx.amount <= 0) continue
    const key = (tx.merchant_name ?? tx.description ?? '').toLowerCase().trim()
    if (!key) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push({ amount: tx.amount, date: tx.date })
  }

  const bills: RecurringBill[] = []

  for (const [key, entries] of groups) {
    if (entries.length < 2) continue

    const amounts = entries.map(e => e.amount)
    const avg = amounts.reduce((s, a) => s + a, 0) / amounts.length
    const allSimilar = amounts.every(a => Math.abs(a - avg) / avg < 0.1)
    if (!allSimilar) continue

    const months = new Set(entries.map(e => e.date.slice(0, 7)))
    if (months.size < 2) continue

    const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date))
    const dayOfMonth = parseInt(sorted[0].date.slice(8, 10), 10)

    const today = new Date()
    let next = new Date(today.getFullYear(), today.getMonth(), dayOfMonth)
    if (next <= today) next = new Date(today.getFullYear(), today.getMonth() + 1, dayOfMonth)

    const displayName = key.charAt(0).toUpperCase() + key.slice(1)

    bills.push({
      name: key,
      displayName,
      amount: Math.round(avg * 100) / 100,
      dayOfMonth,
      occurrences: entries.length,
      nextDate: format(next, 'yyyy-MM-dd'),
      category: inferCategory(key),
    })
  }

  return bills.sort((a, b) => a.nextDate.localeCompare(b.nextDate))
}

export function daysUntil(dateStr: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(dateStr + 'T00:00:00').getTime() - today.getTime()) / 86_400_000)
}

export function useRecurringBills() {
  const now = new Date()
  const { data: txs, isLoading } = useTransactions({
    view: 'all',
    startDate: format(startOfMonth(subMonths(now, 3)), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
  })

  const bills = useMemo(() => detectRecurring(txs ?? []), [txs])

  return { bills, isLoading }
}
