import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'

export function useAccounts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['accounts'],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('accounts')
        .select('*')
        .eq('is_archived', false)
        .order('name')
      if (error) throw error
      return data
    },
  })
}

interface AccountAssignment {
  plaid_account_id: string
  owner_type: 'joint' | 'individual'
  owner_user_id: string | null
}

interface ExchangeTokenPayload {
  public_token: string
  institution_name: string
  institution_id: string
  account_assignments: AccountAssignment[]
}

export function useExchangePlaidToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: ExchangeTokenPayload) => {
      const { data, error } = await supabase.functions.invoke('plaid-exchange-public-token', {
        body: payload,
      })
      if (error) throw error
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['accounts'] })
      qc.invalidateQueries({ queryKey: ['transactions'] })
    },
  })
}

export function useSyncTransactions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('plaid-sync')
      if (error) throw error
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['accounts'] })
    },
  })
}
