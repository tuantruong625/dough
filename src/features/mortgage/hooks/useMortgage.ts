import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAccounts } from '@/features/accounts/hooks/useAccounts'

export function useMortgageAccount() {
  const { data: accounts } = useAccounts()
  return accounts?.find(a => a.account_subtype === 'mortgage') ?? null
}

export function useMortgageDetails(accountId: string | undefined) {
  return useQuery({
    queryKey: ['mortgage-details', accountId],
    enabled: !!accountId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('mortgage_details')
        .select('*')
        .eq('account_id', accountId!)
        .single()
      if (error && error.code !== 'PGRST116') throw error
      return data ?? null
    },
  })
}

export function useUpsertMortgageDetails() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (values: {
      account_id: string
      original_principal: number
      current_principal: number
      interest_rate: number
      term_months: number
      amortization_months: number
      payment_frequency: 'monthly' | 'biweekly' | 'weekly' | 'accelerated_biweekly'
      regular_payment: number
      start_date: string
      renewal_date?: string | null
      prepayment_allowance_pct?: number
    }) => {
      const { error } = await supabase
        .from('mortgage_details')
        .upsert({
          account_id: values.account_id,
          original_principal: values.original_principal,
          current_principal: values.current_principal,
          interest_rate: values.interest_rate,
          term_months: values.term_months,
          amortization_months: values.amortization_months,
          payment_frequency: values.payment_frequency,
          regular_payment: values.regular_payment,
          start_date: values.start_date,
          renewal_date: values.renewal_date ?? null,
          prepayment_allowance_pct: values.prepayment_allowance_pct ?? null,
        }, { onConflict: 'account_id' })
      if (error) throw error
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ['mortgage-details', variables.account_id] })
    },
  })
}
