import { useState } from 'react'
import { formatCurrency, formatShortDate } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useUpdateTransaction, type TransactionWithJoins } from '../hooks/useTransactions'
import { useCategories } from '../hooks/useCategories'

export function TransactionRow({ tx }: { tx: TransactionWithJoins }) {
  const [open, setOpen] = useState(false)
  const update = useUpdateTransaction()
  const { data: categories } = useCategories()

  const label = tx.merchant_name ?? tx.description ?? 'Unknown'
  const isExpense = tx.amount > 0

  async function setCategory(categoryId: string) {
    await update.mutateAsync({ id: tx.id, category_id: categoryId })
  }

  async function toggleTag() {
    const next = tx.tag === 'joint' ? 'individual' : 'joint'
    await update.mutateAsync({ id: tx.id, tag: next })
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 active:bg-muted"
      >
        {/* Category icon */}
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg"
          style={{ backgroundColor: tx.category?.color ? `${tx.category.color}20` : '#f1f5f9' }}
        >
          {tx.category?.icon ?? '📦'}
        </div>

        {/* Details */}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{label}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="text-xs text-muted-foreground">{formatShortDate(tx.date)}</span>
            {tx.is_pending && (
              <Badge variant="outline" className="h-4 px-1 text-[10px]">Pending</Badge>
            )}
            {tx.tag === 'joint' && (
              <Badge variant="secondary" className="h-4 px-1 text-[10px]">Joint</Badge>
            )}
          </div>
        </div>

        {/* Amount */}
        <span className={`text-sm font-semibold tabular-nums ${isExpense ? 'text-foreground' : 'text-green-600'}`}>
          {isExpense ? '-' : '+'}{formatCurrency(Math.abs(tx.amount))}
        </span>
      </button>

      {/* Detail sheet */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader className="mb-4">
            <SheetTitle className="text-left">{label}</SheetTitle>
            <div className="flex items-center gap-2">
              <span className={`text-2xl font-bold ${isExpense ? '' : 'text-green-600'}`}>
                {isExpense ? '-' : '+'}{formatCurrency(Math.abs(tx.amount))}
              </span>
              {tx.is_pending && <Badge variant="outline">Pending</Badge>}
            </div>
            <p className="text-sm text-muted-foreground text-left">
              {formatShortDate(tx.date)} · {tx.account?.name}
              {tx.account?.mask ? ` ••••${tx.account.mask}` : ''}
            </p>
          </SheetHeader>

          {/* Tag toggle */}
          <div className="mb-4">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Expense type
            </p>
            <div className="flex gap-2">
              <button
                onClick={toggleTag}
                className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors ${
                  tx.tag === 'joint' ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'
                }`}
              >
                🤝 Joint
              </button>
              <button
                onClick={toggleTag}
                className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors ${
                  tx.tag === 'individual' ? 'bg-primary text-primary-foreground border-primary' : 'bg-background'
                }`}
              >
                👤 Individual
              </button>
            </div>
          </div>

          {/* Category picker */}
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Category {tx.category_override && <span className="text-primary">(edited)</span>}
            </p>
            <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
              {categories?.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs transition-colors ${
                    tx.category?.id === cat.id ? 'border-primary bg-primary/5' : 'hover:bg-muted'
                  }`}
                >
                  <span className="text-lg leading-none">{cat.icon ?? '📦'}</span>
                  <span className="leading-tight">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
