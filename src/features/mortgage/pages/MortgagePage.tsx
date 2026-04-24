import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { useMortgageAccount, useMortgageDetails, useUpsertMortgageDetails } from '../hooks/useMortgage'
import { generateSchedule, prepaymentScenario, currentPosition, calculatePayment, type PaymentFrequency } from '../lib/amortization'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Slider } from '@/components/ui/slider'
import { formatCurrency } from '@/lib/format'

const schema = z.object({
  original_principal: z.number().positive(),
  current_principal: z.number().positive(),
  interest_rate: z.number().positive().max(25),
  term_months: z.number().int().positive(),
  amortization_months: z.number().int().positive(),
  payment_frequency: z.enum(['monthly', 'biweekly', 'accelerated_biweekly', 'weekly']),
  start_date: z.string().min(1),
  renewal_date: z.string().optional(),
  prepayment_allowance_pct: z.number().min(0).max(25).optional(),
})
type FormValues = z.infer<typeof schema>

const FREQ_LABELS: Record<string, string> = {
  monthly: 'Monthly',
  biweekly: 'Bi-weekly',
  accelerated_biweekly: 'Accelerated Bi-weekly',
  weekly: 'Weekly',
}

export function MortgagePage() {
  const account = useMortgageAccount()
  const { data: details, isLoading } = useMortgageDetails(account?.id)
  const upsert = useUpsertMortgageDetails()
  const [editing, setEditing] = useState(false)
  const [extraPayment, setExtraPayment] = useState(0)

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: details ? {
      original_principal: details.original_principal,
      current_principal: details.current_principal,
      interest_rate: details.interest_rate * 100,
      term_months: details.term_months,
      amortization_months: details.amortization_months,
      payment_frequency: details.payment_frequency,
      start_date: details.start_date,
      renewal_date: details.renewal_date ?? '',
      prepayment_allowance_pct: details.prepayment_allowance_pct ?? undefined,
    } : {
      original_principal: 0,
      current_principal: 0,
      interest_rate: 5.49,
      term_months: 60,
      amortization_months: 300,
      payment_frequency: 'accelerated_biweekly',
      start_date: '',
      prepayment_allowance_pct: 15,
    },
  })

  async function onSubmit(values: FormValues) {
    if (!account) return
    const payment = calculatePayment(
      values.current_principal,
      values.interest_rate / 100,
      values.amortization_months,
      values.payment_frequency as PaymentFrequency
    )
    await upsert.mutateAsync({
      account_id: account.id,
      ...values,
      interest_rate: values.interest_rate / 100,
      regular_payment: Math.round(payment * 100) / 100,
      renewal_date: values.renewal_date || null,
      payment_frequency: values.payment_frequency as PaymentFrequency,
    })
    toast.success('Mortgage details saved')
    setEditing(false)
  }

  // Derived data
  const schedule = details ? generateSchedule({
    principal: details.current_principal,
    annualRate: details.interest_rate,
    amortizationMonths: details.amortization_months,
    frequency: details.payment_frequency as PaymentFrequency,
    startDate: details.start_date,
  }) : []

  const position = schedule.length > 0
    ? currentPosition(schedule, format(new Date(), 'yyyy-MM-dd'))
    : null

  const scenario = details && extraPayment > 0
    ? prepaymentScenario({
      principal: details.current_principal,
      annualRate: details.interest_rate,
      amortizationMonths: details.amortization_months,
      frequency: details.payment_frequency as PaymentFrequency,
      startDate: details.start_date,
    }, extraPayment)
    : null

  const totalInterest = schedule.reduce((s, r) => s + r.interestPortion, 0)

  if (!account && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
        <span className="text-5xl">🏠</span>
        <p className="font-semibold text-lg">No mortgage account connected</p>
        <p className="text-sm text-muted-foreground">
          Connect your RBC mortgage account via Plaid, then come back to set up amortization details.
        </p>
      </div>
    )
  }

  if (!details && !editing) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-8 text-center">
        <span className="text-5xl">🏡</span>
        <p className="font-semibold text-lg">Set up your mortgage</p>
        <p className="text-sm text-muted-foreground">
          Enter your mortgage details to track amortization and run prepayment scenarios.
        </p>
        <Button onClick={() => setEditing(true)}>Enter mortgage details</Button>
      </div>
    )
  }

  if (editing || !details) {
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">Mortgage Details</h1>
          {details && <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button>}
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          {[
            { name: 'original_principal' as const, label: 'Original principal ($)' },
            { name: 'current_principal' as const, label: 'Current balance ($)' },
          ].map(f => (
            <div key={f.name} className="space-y-1">
              <Label>{f.label}</Label>
              <Input type="number" step="0.01" {...register(f.name, { valueAsNumber: true })} />
              {errors[f.name] && <p className="text-xs text-destructive">{errors[f.name]?.message}</p>}
            </div>
          ))}
          <div className="space-y-1">
            <Label>Interest rate (% — e.g. 5.49)</Label>
            <Input type="number" step="0.01" {...register('interest_rate', { valueAsNumber: true })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Term (months)</Label>
              <Input type="number" {...register('term_months', { valueAsNumber: true })} />
            </div>
            <div className="space-y-1">
              <Label>Amortization (months)</Label>
              <Input type="number" {...register('amortization_months', { valueAsNumber: true })} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Payment frequency</Label>
            <select className="w-full rounded-md border bg-background px-3 py-2 text-sm" {...register('payment_frequency')}>
              {Object.entries(FREQ_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Start date</Label>
              <Input type="date" {...register('start_date')} />
            </div>
            <div className="space-y-1">
              <Label>Renewal date</Label>
              <Input type="date" {...register('renewal_date')} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Prepayment allowance (%)</Label>
            <Input type="number" step="1" {...register('prepayment_allowance_pct', { valueAsNumber: true })} />
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting}>Save mortgage details</Button>
        </form>
      </div>
    )
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Mortgage</h1>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit</Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground uppercase tracking-wide">Balance</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{formatCurrency(details.current_principal)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground uppercase tracking-wide">Rate</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{(details.interest_rate * 100).toFixed(2)}%</p>
            {details.renewal_date && <p className="text-xs text-muted-foreground">Renews {details.renewal_date}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground uppercase tracking-wide">Payment</CardTitle></CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">{formatCurrency(details.regular_payment)}</p>
            <p className="text-xs text-muted-foreground">{FREQ_LABELS[details.payment_frequency]}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-1"><CardTitle className="text-xs text-muted-foreground uppercase tracking-wide">Total Interest</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{formatCurrency(totalInterest)}</p></CardContent>
        </Card>
      </div>

      {/* Amortization progress */}
      {position && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Amortization Progress</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Progress value={position.percentComplete} className="h-3" />
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                <p className="font-semibold">{position.percentComplete.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground">Complete</p>
              </div>
              <div>
                <p className="font-semibold">{formatCurrency(position.principalPaid)}</p>
                <p className="text-xs text-muted-foreground">Principal paid</p>
              </div>
              <div>
                <p className="font-semibold">{formatCurrency(position.interestPaid)}</p>
                <p className="text-xs text-muted-foreground">Interest paid</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Prepayment simulator */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Prepayment Simulator</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <div className="flex justify-between mb-2">
              <span className="text-sm">Extra monthly payment</span>
              <span className="text-sm font-semibold">{formatCurrency(extraPayment)}</span>
            </div>
            <Slider
              min={0}
              max={2000}
              step={50}
              value={[extraPayment]}
              onValueChange={(vals) => { const v = Array.isArray(vals) ? vals[0] : vals; setExtraPayment(v as number) }}
            />
          </div>

          {scenario && scenario.monthsSaved > 0 ? (
            <div className="rounded-xl bg-green-50 dark:bg-green-950 p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Months saved</span>
                <span className="font-semibold text-green-700 dark:text-green-300">
                  {scenario.monthsSaved} months ({(scenario.monthsSaved / 12).toFixed(1)} years)
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Interest saved</span>
                <span className="font-semibold text-green-700 dark:text-green-300">
                  {formatCurrency(scenario.interestSaved)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">New payoff</span>
                <span className="font-semibold">
                  {Math.floor(scenario.newPayoffMonths / 12)}y {scenario.newPayoffMonths % 12}m
                </span>
              </div>
            </div>
          ) : extraPayment === 0 ? (
            <p className="text-sm text-center text-muted-foreground">
              Drag the slider to see how extra payments reduce your mortgage.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* Upcoming payments */}
      {schedule.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Upcoming Payments</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-1.5">
              {schedule
                .filter(r => r.scheduledDate >= format(new Date(), 'yyyy-MM-dd'))
                .slice(0, 5)
                .map(r => (
                  <div key={r.paymentNumber} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{r.scheduledDate}</span>
                    <div className="flex gap-4 tabular-nums">
                      <span className="text-xs text-muted-foreground">P: {formatCurrency(r.principalPortion)}</span>
                      <span className="text-xs text-muted-foreground">I: {formatCurrency(r.interestPortion)}</span>
                      <span className="font-medium">{formatCurrency(r.payment)}</span>
                    </div>
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
