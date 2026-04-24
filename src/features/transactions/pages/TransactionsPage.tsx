import { useState, useMemo } from 'react'
import { format, startOfMonth, endOfMonth, subMonths, startOfYear } from 'date-fns'
import { SlidersHorizontal, X } from 'lucide-react'
import { useTransactions, type TransactionWithJoins } from '../hooks/useTransactions'
import { useCategories } from '../hooks/useCategories'
import { TransactionRow } from '../components/TransactionRow'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { formatCurrency } from '@/lib/format'

type View = 'all' | 'joint' | 'individual'
type DatePreset = 'this_month' | 'last_month' | '3_months' | 'this_year'
type TxType = 'expense' | 'income'

interface Filters {
  datePreset?: DatePreset
  categoryId?: string
  txType?: TxType
  amountMin?: number
  amountMax?: number
}

const DATE_PRESETS: { key: DatePreset; label: string }[] = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: '3_months',   label: '3 months' },
  { key: 'this_year',  label: 'This year' },
]

function getDateRange(preset: DatePreset) {
  const now = new Date()
  const fmt = (d: Date) => format(d, 'yyyy-MM-dd')
  switch (preset) {
    case 'this_month':  return { startDate: fmt(startOfMonth(now)), endDate: fmt(endOfMonth(now)) }
    case 'last_month': {
      const last = subMonths(now, 1)
      return { startDate: fmt(startOfMonth(last)), endDate: fmt(endOfMonth(last)) }
    }
    case '3_months':  return { startDate: fmt(startOfMonth(subMonths(now, 2))), endDate: fmt(endOfMonth(now)) }
    case 'this_year': return { startDate: fmt(startOfYear(now)), endDate: fmt(endOfMonth(now)) }
  }
}

function groupByDate(transactions: TransactionWithJoins[] | undefined) {
  if (!transactions) return []
  const groups: Record<string, TransactionWithJoins[]> = {}
  for (const tx of transactions) {
    if (!groups[tx.date]) groups[tx.date] = []
    groups[tx.date].push(tx)
  }
  return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a))
}

function formatGroupDate(dateStr: string): string {
  const date = new Date(dateStr + 'T12:00:00')
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  if (dateStr === today.toISOString().split('T')[0]) return 'Today'
  if (dateStr === yesterday.toISOString().split('T')[0]) return 'Yesterday'
  return date.toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' })
}

const EMPTY_FILTERS: Filters = {}

export function TransactionsPage() {
  const [view, setView] = useState<View>('all')
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)

  // Staged state — only committed when the user taps Apply
  const [staged, setStaged] = useState<Filters>(EMPTY_FILTERS)
  const [stagedAmountMin, setStagedAmountMin] = useState('')
  const [stagedAmountMax, setStagedAmountMax] = useState('')

  const { data: categories } = useCategories()
  const dateRange = filters.datePreset ? getDateRange(filters.datePreset) : {}

  const { data: transactions, isLoading } = useTransactions({
    view,
    search: search || undefined,
    categoryId: filters.categoryId,
    txType: filters.txType,
    amountMin: filters.amountMin,
    amountMax: filters.amountMax,
    ...dateRange,
  })

  const groups = groupByDate(transactions)
  const totalSpend = transactions
    ?.filter(tx => tx.amount > 0 && !tx.is_pending)
    .reduce((sum, tx) => sum + tx.amount, 0) ?? 0

  const activeFilterCount = [
    filters.datePreset,
    filters.categoryId,
    filters.txType,
    filters.amountMin != null || filters.amountMax != null ? 'amount' : undefined,
  ].filter(Boolean).length

  const activeCategoryName = useMemo(
    () => categories?.find(c => c.id === filters.categoryId)?.name,
    [categories, filters.categoryId],
  )

  function openFilter() {
    setStaged({ ...filters })
    setStagedAmountMin(filters.amountMin != null ? String(filters.amountMin) : '')
    setStagedAmountMax(filters.amountMax != null ? String(filters.amountMax) : '')
    setFilterOpen(true)
  }

  function applyFilters() {
    const amountMin = stagedAmountMin !== '' ? Number(stagedAmountMin) : undefined
    const amountMax = stagedAmountMax !== '' ? Number(stagedAmountMax) : undefined
    setFilters({ ...staged, amountMin, amountMax })
    setFilterOpen(false)
  }

  function clearAllFilters() {
    setFilters(EMPTY_FILTERS)
    setFilterOpen(false)
  }

  function removeFilter(key: keyof Filters | 'amount') {
    if (key === 'amount') {
      setFilters(f => ({ ...f, amountMin: undefined, amountMax: undefined }))
    } else {
      setFilters(f => ({ ...f, [key]: undefined }))
    }
  }

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b">
        <div className="px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">Transactions</h1>
            <span className="text-sm text-muted-foreground">{formatCurrency(totalSpend)} spent</span>
          </div>

          {/* View toggle */}
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {(['all', 'joint', 'individual'] as View[]).map(v => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                  view === v ? 'bg-background shadow-sm' : 'text-muted-foreground'
                }`}
              >
                {v === 'all' ? 'All' : v === 'joint' ? '🤝 Joint' : '👤 Mine'}
              </button>
            ))}
          </div>

          {/* Search + filter button */}
          <div className="flex gap-2">
            <Input
              placeholder="Search transactions..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="h-9 flex-1"
            />
            <button
              onClick={openFilter}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
                activeFilterCount > 0
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-input bg-background text-muted-foreground hover:bg-muted'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              {activeFilterCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Active filter chips */}
          {activeFilterCount > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {filters.datePreset && (
                <Chip onRemove={() => removeFilter('datePreset')}>
                  {DATE_PRESETS.find(p => p.key === filters.datePreset)?.label}
                </Chip>
              )}
              {filters.txType && (
                <Chip onRemove={() => removeFilter('txType')}>
                  {filters.txType === 'expense' ? '↑ Expenses' : '↓ Income'}
                </Chip>
              )}
              {filters.categoryId && activeCategoryName && (
                <Chip onRemove={() => removeFilter('categoryId')}>
                  {categories?.find(c => c.id === filters.categoryId)?.icon} {activeCategoryName}
                </Chip>
              )}
              {(filters.amountMin != null || filters.amountMax != null) && (
                <Chip onRemove={() => removeFilter('amount')}>
                  {filters.amountMin != null && filters.amountMax != null
                    ? `$${filters.amountMin}–$${filters.amountMax}`
                    : filters.amountMin != null
                    ? `≥ $${filters.amountMin}`
                    : `≤ $${filters.amountMax}`}
                </Chip>
              )}
              <button
                onClick={clearAllFilters}
                className="rounded-full px-2.5 py-1 text-xs text-muted-foreground underline underline-offset-2"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-1 p-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
          <span className="text-4xl">🧾</span>
          <p className="font-medium">No transactions found</p>
          <p className="text-sm text-muted-foreground px-8">
            {activeFilterCount > 0 || search
              ? 'Try adjusting your filters.'
              : 'Connect your bank accounts to start seeing transactions.'}
          </p>
        </div>
      ) : (
        <div className="pb-4">
          {groups.map(([date, txs]) => (
            <div key={date}>
              <div className="flex items-center justify-between px-4 py-2 bg-muted/30">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  {formatGroupDate(date)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatCurrency(txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0))}
                </span>
              </div>
              <div className="divide-y">
                {txs.map(tx => <TransactionRow key={tx.id} tx={tx} />)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Filter sheet */}
      <Sheet open={filterOpen} onOpenChange={v => !v && setFilterOpen(false)}>
        <SheetContent side="bottom" className="rounded-t-2xl max-h-[90vh] overflow-y-auto px-6 pb-8">
          <SheetHeader className="mb-5">
            <SheetTitle>Filter transactions</SheetTitle>
          </SheetHeader>

          {/* Date range */}
          <FilterSection label="Date range">
            <div className="grid grid-cols-2 gap-2">
              {DATE_PRESETS.map(p => (
                <ToggleChip
                  key={p.key}
                  active={staged.datePreset === p.key}
                  onClick={() => setStaged(s => ({ ...s, datePreset: s.datePreset === p.key ? undefined : p.key }))}
                >
                  {p.label}
                </ToggleChip>
              ))}
            </div>
          </FilterSection>

          {/* Transaction type */}
          <FilterSection label="Type">
            <div className="grid grid-cols-2 gap-2">
              <ToggleChip
                active={staged.txType === 'expense'}
                onClick={() => setStaged(s => ({ ...s, txType: s.txType === 'expense' ? undefined : 'expense' }))}
              >
                ↑ Expenses
              </ToggleChip>
              <ToggleChip
                active={staged.txType === 'income'}
                onClick={() => setStaged(s => ({ ...s, txType: s.txType === 'income' ? undefined : 'income' }))}
              >
                ↓ Income
              </ToggleChip>
            </div>
          </FilterSection>

          {/* Amount range */}
          <FilterSection label="Amount range">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                <Input
                  type="number"
                  placeholder="Min"
                  value={stagedAmountMin}
                  onChange={e => setStagedAmountMin(e.target.value)}
                  className="pl-7 h-9"
                />
              </div>
              <span className="text-muted-foreground text-sm">–</span>
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
                <Input
                  type="number"
                  placeholder="Max"
                  value={stagedAmountMax}
                  onChange={e => setStagedAmountMax(e.target.value)}
                  className="pl-7 h-9"
                />
              </div>
            </div>
          </FilterSection>

          {/* Category */}
          <FilterSection label="Category">
            <div className="grid grid-cols-3 gap-1.5">
              {categories?.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setStaged(s => ({ ...s, categoryId: s.categoryId === cat.id ? undefined : cat.id }))}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs transition-colors ${
                    staged.categoryId === cat.id ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted'
                  }`}
                >
                  <span className="text-lg leading-none">{cat.icon ?? '📦'}</span>
                  <span className="leading-tight">{cat.name}</span>
                </button>
              ))}
            </div>
          </FilterSection>

          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1" onClick={clearAllFilters}>
              Clear all
            </Button>
            <Button className="flex-1" onClick={applyFilters}>
              Apply
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function Chip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <button
      onClick={onRemove}
      className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
    >
      {children}
      <X className="h-3 w-3" />
    </button>
  )
}

function FilterSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 mb-6">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</p>
      {children}
    </div>
  )
}

function ToggleChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-lg border py-2.5 text-sm font-medium transition-colors ${
        active ? 'border-primary bg-primary/5 text-primary' : 'hover:bg-muted'
      }`}
    >
      {children}
    </button>
  )
}
