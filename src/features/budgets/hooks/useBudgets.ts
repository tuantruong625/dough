import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { format, startOfMonth, endOfMonth } from 'date-fns'
import { useAuth } from '@/features/auth/hooks/useAuth'

export interface BudgetWithProgress {
  id: string
  category_id: string
  scope: 'household' | 'individual'
  user_id: string | null
  monthly_amount: number
  alert_threshold_pct: number
  category: { id: string; name: string; icon: string | null; color: string | null; budget_group: string | null }
  spent: number
  pct: number
  status: 'ok' | 'warn' | 'over'
}

export function useBudgets() {
  const { user } = useAuth()
  const now = new Date()
  const startDate = format(startOfMonth(now), 'yyyy-MM-dd')
  const endDate = format(endOfMonth(now), 'yyyy-MM-dd')

  return useQuery({
    queryKey: ['budgets', startDate],
    enabled: !!user,
    queryFn: async () => {
      const [{ data: budgets, error: bErr }, { data: transactions, error: tErr }] = await Promise.all([
        supabase
          .from('budgets')
          .select('*, category:categories(id, name, icon, color, budget_group)')
          .or(`effective_to.is.null,effective_to.gte.${startDate}`)
          .lte('effective_from', endDate),
        supabase
          .from('transactions')
          .select('category_id, amount')
          .gte('date', startDate)
          .lte('date', endDate)
          .eq('is_hidden', false)
          .gt('amount', 0),
      ])

      if (bErr) throw bErr
      if (tErr) throw tErr

      // Sum spend per category
      const spendByCategory: Record<string, number> = {}
      for (const tx of transactions ?? []) {
        if (tx.category_id) {
          spendByCategory[tx.category_id] = (spendByCategory[tx.category_id] ?? 0) + tx.amount
        }
      }

      return (budgets ?? []).map(b => {
        const category = b.category as unknown as { id: string; name: string; icon: string | null; color: string | null; budget_group: string | null }
        const spent = spendByCategory[b.category_id] ?? 0
        const pct = b.monthly_amount > 0 ? (spent / b.monthly_amount) * 100 : 0
        const status = pct >= 100 ? 'over' : pct >= b.alert_threshold_pct ? 'warn' : 'ok'
        return { ...b, category, spent, pct, status } as BudgetWithProgress
      }).sort((a, b) => b.pct - a.pct)
    },
  })
}

export function useUpsertBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (values: {
      id?: string
      category_id: string
      scope: 'household' | 'individual'
      user_id?: string | null
      monthly_amount: number
      alert_threshold_pct: number
    }) => {
      const effectiveFrom = format(startOfMonth(new Date()), 'yyyy-MM-dd')
      if (values.id) {
        const { error } = await supabase
          .from('budgets')
          .update({ monthly_amount: values.monthly_amount, alert_threshold_pct: values.alert_threshold_pct })
          .eq('id', values.id)
        if (error) throw error
      } else {
        const { data: { user } } = await supabase.auth.getUser()
        const { data: profile } = await supabase
          .from('profiles')
          .select('household_id')
          .eq('id', user!.id)
          .single()
        const { error } = await supabase.from('budgets').insert({
          household_id: profile!.household_id as string,
          category_id: values.category_id,
          scope: values.scope,
          user_id: values.user_id ?? null,
          monthly_amount: values.monthly_amount,
          alert_threshold_pct: values.alert_threshold_pct,
          effective_from: effectiveFrom,
          effective_to: null,
        })
        if (error) throw error
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}

export function useDeleteBudget() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('budgets').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['budgets'] }),
  })
}
