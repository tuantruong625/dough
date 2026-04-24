import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useCategories } from '@/features/transactions/hooks/useCategories'
import { useUpsertBudget, useDeleteBudget, type BudgetWithProgress } from '../hooks/useBudgets'

const schema = z.object({
  category_id: z.string().min(1),
  monthly_amount: z.number().positive('Must be greater than 0'),
  alert_threshold_pct: z.number().min(1).max(100),
  scope: z.enum(['household', 'individual']),
})
type FormValues = z.infer<typeof schema>

interface Props {
  open: boolean
  budget?: BudgetWithProgress | null
  onClose: () => void
}

export function BudgetEditor({ open, budget, onClose }: Props) {
  const { data: categories } = useCategories()
  const upsert = useUpsertBudget()
  const deleteBudget = useDeleteBudget()

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } =
    useForm<FormValues>({
      resolver: zodResolver(schema),
      defaultValues: {
        category_id: '',
        monthly_amount: 0,
        alert_threshold_pct: 80,
        scope: 'household',
      },
    })

  useEffect(() => {
    if (budget) {
      reset({
        category_id: budget.category_id,
        monthly_amount: budget.monthly_amount,
        alert_threshold_pct: budget.alert_threshold_pct,
        scope: budget.scope,
      })
    } else {
      reset({ category_id: '', monthly_amount: 0, alert_threshold_pct: 80, scope: 'household' })
    }
  }, [budget, reset])

  async function onSubmit(values: FormValues) {
    await upsert.mutateAsync({ ...values, id: budget?.id })
    toast.success(budget ? 'Budget updated' : 'Budget created')
    onClose()
  }

  async function onDelete() {
    if (!budget) return
    await deleteBudget.mutateAsync(budget.id)
    toast.success('Budget removed')
    onClose()
  }

  const selectedCatId = watch('category_id')
  const selectedCat = categories?.find(c => c.id === selectedCatId)

  return (
    <Sheet open={open} onOpenChange={v => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl max-h-[90vh] overflow-y-auto px-6 pb-8">
        <SheetHeader className="mb-4">
          <SheetTitle>{budget ? 'Edit budget' : 'New budget'}</SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Category picker */}
          {!budget && (
            <div className="space-y-1.5">
              <Label>Category</Label>
              <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
                {categories?.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setValue('category_id', cat.id)}
                    className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs transition-colors ${
                      selectedCatId === cat.id ? 'border-primary bg-primary/5' : 'hover:bg-muted'
                    }`}
                  >
                    <span className="text-lg leading-none">{cat.icon ?? '📦'}</span>
                    <span className="leading-tight">{cat.name}</span>
                  </button>
                ))}
              </div>
              {errors.category_id && <p className="text-sm text-destructive">Select a category</p>}
            </div>
          )}

          {budget && (
            <div className="flex items-center gap-2 rounded-lg bg-muted p-3">
              <span className="text-2xl">{budget.category.icon ?? '📦'}</span>
              <span className="font-medium">{budget.category.name}</span>
            </div>
          )}

          {/* Amount */}
          <div className="space-y-1.5">
            <Label>Monthly budget (CAD)</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
              <Input
                type="number"
                step="0.01"
                className="pl-7"
                placeholder="500.00"
                {...register('monthly_amount', { valueAsNumber: true })}
              />
            </div>
            {errors.monthly_amount && <p className="text-sm text-destructive">{errors.monthly_amount.message}</p>}
          </div>

          {/* Alert threshold */}
          <div className="space-y-1.5">
            <Label>Alert me at (%)</Label>
            <Input
              type="number"
              min={1}
              max={100}
              {...register('alert_threshold_pct', { valueAsNumber: true })}
            />
            <p className="text-xs text-muted-foreground">
              You'll be notified when you hit this percentage of your budget.
            </p>
          </div>

          {/* Scope */}
          <div className="space-y-1.5">
            <Label>Applies to</Label>
            <div className="flex gap-2">
              {(['household', 'individual'] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setValue('scope', s)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors ${
                    watch('scope') === s ? 'bg-primary text-primary-foreground border-primary' : ''
                  }`}
                >
                  {s === 'household' ? '🤝 Both of us' : '👤 Just me'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            {budget && (
              <Button
                type="button"
                variant="destructive"
                onClick={onDelete}
                disabled={deleteBudget.isPending}
              >
                Delete
              </Button>
            )}
            <Button type="submit" className="flex-1" disabled={isSubmitting}>
              {budget ? 'Save changes' : `Set budget${selectedCat ? ` for ${selectedCat.name}` : ''}`}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
