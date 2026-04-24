import { useState } from 'react'
import { format } from 'date-fns'
import { useBudgets, type BudgetWithProgress } from '../hooks/useBudgets'
import { BudgetEditor } from '../components/BudgetEditor'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/format'

const GROUP_LABELS: Record<string, string> = {
  need: '🏠 Needs',
  want: '🎉 Wants',
  savings: '💰 Savings',
  other: '📦 Other',
}

function BudgetCard({ budget, onEdit }: { budget: BudgetWithProgress; onEdit: () => void }) {
  const remaining = budget.monthly_amount - budget.spent

  return (
    <button
      onClick={onEdit}
      className="w-full rounded-xl border bg-card p-4 text-left transition-colors hover:bg-muted/30"
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{budget.category.icon ?? '📦'}</span>
        <span className="font-medium flex-1">{budget.category.name}</span>
        {budget.status !== 'ok' && (
          <Badge variant={budget.status === 'over' ? 'destructive' : 'outline'}
            className={budget.status === 'warn' ? 'border-amber-500 text-amber-600' : ''}>
            {budget.status === 'over' ? 'Over budget' : 'Heads up'}
          </Badge>
        )}
        {budget.scope === 'individual' && (
          <Badge variant="secondary" className="text-xs">Mine</Badge>
        )}
      </div>

      <Progress
        value={Math.min(budget.pct, 100)}
        className="h-2 mb-2"
      />

      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">
          {formatCurrency(budget.spent)} spent
        </span>
        <span className={remaining < 0 ? 'text-destructive font-medium' : 'text-muted-foreground'}>
          {remaining < 0
            ? `${formatCurrency(Math.abs(remaining))} over`
            : `${formatCurrency(remaining)} left`}
        </span>
      </div>
      <p className="text-xs text-muted-foreground mt-0.5">
        of {formatCurrency(budget.monthly_amount)} budget
      </p>
    </button>
  )
}

export function BudgetsPage() {
  const { data: budgets, isLoading } = useBudgets()
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<BudgetWithProgress | null>(null)

  function openNew() {
    setEditing(null)
    setEditorOpen(true)
  }

  function openEdit(budget: BudgetWithProgress) {
    setEditing(budget)
    setEditorOpen(true)
  }

  // Group by budget_group
  const grouped = budgets?.reduce<Record<string, BudgetWithProgress[]>>((acc, b) => {
    const key = b.category.budget_group ?? 'other'
    if (!acc[key]) acc[key] = []
    acc[key].push(b)
    return acc
  }, {})

  const totalBudgeted = budgets?.reduce((s, b) => s + b.monthly_amount, 0) ?? 0
  const totalSpent = budgets?.reduce((s, b) => s + b.spent, 0) ?? 0
  const overallPct = totalBudgeted > 0 ? (totalSpent / totalBudgeted) * 100 : 0

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 pt-4 pb-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-xl font-bold">Budgets</h1>
            <p className="text-xs text-muted-foreground">{format(new Date(), 'MMMM yyyy')}</p>
          </div>
          <Button size="sm" onClick={openNew}>+ New</Button>
        </div>

        {/* Overall progress */}
        {budgets && budgets.length > 0 && (
          <div className="rounded-xl bg-muted p-3">
            <div className="flex justify-between text-sm mb-1.5">
              <span className="font-medium">Overall</span>
              <span className="text-muted-foreground">
                {formatCurrency(totalSpent)} / {formatCurrency(totalBudgeted)}
              </span>
            </div>
            <Progress value={Math.min(overallPct, 100)} className="h-2" />
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4 space-y-6">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))
        ) : !budgets || budgets.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <span className="text-5xl">🎯</span>
            <div>
              <p className="font-semibold text-lg">No budgets set yet</p>
              <p className="text-sm text-muted-foreground mt-1 px-8">
                Set monthly targets by category to track your spending.
              </p>
            </div>
            <Button onClick={openNew}>Set your first budget</Button>
          </div>
        ) : (
          Object.entries(grouped ?? {}).map(([group, items]) => (
            <div key={group}>
              <h2 className="text-sm font-semibold text-muted-foreground mb-2">
                {GROUP_LABELS[group] ?? group}
              </h2>
              <div className="space-y-2">
                {items.map(b => (
                  <BudgetCard key={b.id} budget={b} onEdit={() => openEdit(b)} />
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <BudgetEditor
        open={editorOpen}
        budget={editing}
        onClose={() => setEditorOpen(false)}
      />
    </div>
  )
}
