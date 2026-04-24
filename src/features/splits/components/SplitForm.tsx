import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useProfile, useHouseholdMembers } from '@/features/household/hooks/useHousehold'
import { useCreateSplit } from '../hooks/useSplits'

const schema = z.object({
  total_amount: z.number().positive('Amount must be positive'),
  split_type: z.enum(['equal', 'percentage', 'amount']),
  payer_user_id: z.string().min(1, 'Select who paid'),
  note: z.string().optional(),
  custom_payer_pct: z.number().min(0).max(100).optional(),
  custom_payer_amount: z.number().min(0).optional(),
})
type FormValues = z.infer<typeof schema>

interface Props {
  open: boolean
  onClose: () => void
  transactionId?: string
  prefillAmount?: number
}

export function SplitForm({ open, onClose, transactionId, prefillAmount }: Props) {
  const { data: profile } = useProfile()
  const { data: members } = useHouseholdMembers()
  const partner = members?.find(m => m.id !== profile?.id)
  const createSplit = useCreateSplit()

  const { register, handleSubmit, watch, setValue, reset, formState: { errors, isSubmitting } } =
    useForm<FormValues>({
      resolver: zodResolver(schema),
      defaultValues: {
        total_amount: prefillAmount ?? 0,
        split_type: 'equal',
        payer_user_id: profile?.id ?? '',
        note: '',
      },
    })

  const splitType = watch('split_type')
  const totalAmount = watch('total_amount') ?? 0
  const payerUserId = watch('payer_user_id')
  const customPayerPct = watch('custom_payer_pct') ?? 50
  const customPayerAmount = watch('custom_payer_amount') ?? totalAmount / 2

  function calcShares(): { payerShare: number; payeeShare: number } {
    if (splitType === 'equal') {
      const half = Math.round(totalAmount * 100 / 2) / 100
      return { payerShare: half, payeeShare: totalAmount - half }
    }
    if (splitType === 'percentage') {
      const payerShare = Math.round(totalAmount * customPayerPct / 100 * 100) / 100
      return { payerShare, payeeShare: Math.round((totalAmount - payerShare) * 100) / 100 }
    }
    const payerShare = Math.min(customPayerAmount, totalAmount)
    return { payerShare, payeeShare: Math.round((totalAmount - payerShare) * 100) / 100 }
  }

  const { payerShare, payeeShare } = calcShares()
  const payerName = payerUserId === profile?.id ? profile?.display_name : partner?.display_name
  const payeeName = payerUserId === profile?.id ? partner?.display_name : profile?.display_name

  async function onSubmit(values: FormValues) {
    const { payerShare, payeeShare } = calcShares()
    await createSplit.mutateAsync({
      transaction_id: transactionId,
      payer_user_id: values.payer_user_id,
      total_amount: values.total_amount,
      split_type: values.split_type,
      payer_share: payerShare,
      payee_share: payeeShare,
      note: values.note || undefined,
    })
    toast.success('Split logged')
    reset()
    onClose()
  }

  return (
    <Sheet open={open} onOpenChange={v => !v && onClose()}>
      <SheetContent side="bottom" className="rounded-t-2xl">
        <SheetHeader className="mb-4">
          <SheetTitle>Log a split</SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Amount */}
          <div className="space-y-1.5">
            <Label>Total amount (CAD)</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
              <Input type="number" step="0.01" className="pl-7" {...register('total_amount')} />
            </div>
            {errors.total_amount && <p className="text-sm text-destructive">{errors.total_amount.message}</p>}
          </div>

          {/* Who paid */}
          <div className="space-y-1.5">
            <Label>Who paid?</Label>
            <div className="flex gap-2">
              {[
                { id: profile?.id ?? '', name: profile?.display_name ?? 'Me' },
                { id: partner?.id ?? '', name: partner?.display_name ?? 'Partner' },
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  disabled={!p.id}
                  onClick={() => setValue('payer_user_id', p.id)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium transition-colors ${
                    payerUserId === p.id ? 'bg-primary text-primary-foreground border-primary' : ''
                  } disabled:opacity-40`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {/* Split type */}
          <div className="space-y-1.5">
            <Label>Split</Label>
            <div className="flex gap-1 rounded-lg bg-muted p-1">
              {(['equal', 'percentage', 'amount'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setValue('split_type', t)}
                  className={`flex-1 rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                    splitType === t ? 'bg-background shadow-sm' : 'text-muted-foreground'
                  }`}
                >
                  {t === 'equal' ? '50/50' : t === 'percentage' ? '%' : 'Custom $'}
                </button>
              ))}
            </div>

            {splitType === 'percentage' && (
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  className="w-24"
                  {...register('custom_payer_pct')}
                />
                <span className="text-sm text-muted-foreground">% for {payerName}</span>
              </div>
            )}
            {splitType === 'amount' && (
              <div className="relative w-36">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input type="number" step="0.01" className="pl-7" {...register('custom_payer_amount')} />
              </div>
            )}
          </div>

          {/* Preview */}
          {totalAmount > 0 && (
            <div className="rounded-lg bg-muted p-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{payerName} pays</span>
                <span className="font-medium">${payerShare.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{payeeName ?? 'Partner'} pays</span>
                <span className="font-medium">${payeeShare.toFixed(2)}</span>
              </div>
            </div>
          )}

          {/* Note */}
          <div className="space-y-1.5">
            <Label>Note (optional)</Label>
            <Input placeholder="e.g. Dinner at Alo" {...register('note')} />
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting || !partner}>
            {!partner ? 'Invite partner first' : 'Log split'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
