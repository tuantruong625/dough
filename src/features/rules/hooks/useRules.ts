import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { RULE_EVALUATORS, type RuleKey, type RuleInput, type RuleConfig } from '../lib/evaluators'
import type { Json } from '@/types/database'
import { useAccounts } from '@/features/accounts/hooks/useAccounts'
import { useTransactions } from '@/features/transactions/hooks/useTransactions'
import { format, startOfMonth, endOfMonth } from 'date-fns'

export function useFinancialRules() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['financial-rules'],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('financial_rules')
        .select('*')
        .order('rule_key')
      if (error) throw error
      return data
    },
  })
}

export function useToggleRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ ruleKey, enabled, config }: { ruleKey: RuleKey; enabled: boolean; config?: RuleConfig }) => {
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile } = await supabase.from('profiles').select('household_id').eq('id', user!.id).single()

      const { error } = await supabase.from('financial_rules').upsert({
        household_id: profile!.household_id as string,
        rule_key: ruleKey,
        is_enabled: enabled,
        config: (config ?? {}) as unknown as Json,
      }, { onConflict: 'household_id,rule_key' })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['financial-rules'] }),
  })
}

export function useUpdateRuleConfig() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, config }: { id: string; config: RuleConfig }) => {
      const { error } = await supabase.from('financial_rules').update({ config: config as unknown as Json }).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['financial-rules'] }),
  })
}

export function useEvaluatedRules() {
  const { data: rules } = useFinancialRules()
  const { data: accounts } = useAccounts()
  const now = new Date()
  const { data: monthTx } = useTransactions({
    view: 'all',
    startDate: format(startOfMonth(now), 'yyyy-MM-dd'),
    endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
  })

  if (!rules || !accounts) return []

  // Build input from account balances and transactions
  const creditAccounts = accounts.filter(a => a.account_type === 'credit')
  const mortgageAccount = accounts.find(a => a.account_subtype === 'mortgage')

  const creditBalance = creditAccounts.reduce((s, a) => s + Math.abs(a.current_balance ?? 0), 0)
  const creditLimit = creditAccounts.reduce((s, a) => s + Math.abs(a.available_balance ?? 0) + Math.abs(a.current_balance ?? 0), 0)

  const txs = monthTx ?? []
  const categorySpend = txs.reduce<Record<string, number>>((acc, tx) => {
    if (tx.amount > 0 && tx.category?.budget_group) {
      acc[tx.category.budget_group] = (acc[tx.category.budget_group] ?? 0) + tx.amount
    }
    return acc
  }, {})

  return rules
    .filter(r => r.is_enabled)
    .map(rule => {
      const config = (rule.config ?? {}) as RuleConfig
      const input: RuleInput = {
        monthlyNeeds: categorySpend['need'] ?? 0,
        monthlyWants: categorySpend['want'] ?? 0,
        monthlySavings: categorySpend['savings'] ?? 0,
        totalMonthlySpend: txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0),
        grossMonthlyIncome: config.gross_monthly_income ?? 0,
        monthlyHousingCost: categorySpend['need'] ?? 0,
        totalDebtPayments: (mortgageAccount?.current_balance ? Math.abs(mortgageAccount.current_balance) * 0.005 : 0),
        liquidSavings: accounts.filter(a => a.account_type === 'depository').reduce((s, a) => s + (a.current_balance ?? 0), 0),
        creditBalance,
        creditLimit,
        mortgageBalance: mortgageAccount ? Math.abs(mortgageAccount.current_balance ?? 0) : 0,
        config,
      }
      const result = RULE_EVALUATORS[rule.rule_key as RuleKey]?.(input)
      return { rule, result }
    })
    .filter(r => r.result)
}
