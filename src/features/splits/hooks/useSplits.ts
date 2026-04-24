import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useProfile } from '@/features/household/hooks/useHousehold'

export interface SplitWithDetails {
  id: string
  transaction_id: string | null
  payer_user_id: string
  total_amount: number
  payer_share: number
  payee_share: number
  split_type: 'equal' | 'percentage' | 'amount'
  status: 'pending' | 'settled' | 'cancelled'
  settled_at: string | null
  note: string | null
  created_at: string
  payer: { id: string; display_name: string } | null
  transaction: { merchant_name: string | null; description: string | null; date: string } | null
}

export function useSplits(statusFilter: 'pending' | 'settled' | 'all' = 'pending') {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['splits', statusFilter],
    enabled: !!user,
    queryFn: async () => {
      let q = supabase
        .from('splits')
        .select(`
          *,
          payer:profiles!payer_user_id(id, display_name),
          transaction:transactions(merchant_name, description, date)
        `)
        .order('created_at', { ascending: false })

      if (statusFilter !== 'all') q = q.eq('status', statusFilter)

      const { data, error } = await q
      if (error) throw error
      return data as unknown as SplitWithDetails[]
    },
  })
}

export function useRunningBalance() {
  const { data: profile } = useProfile()
  const { data: splits } = useSplits('pending')

  if (!profile || !splits) return { youOwe: 0, theyOwe: 0, net: 0 }

  let youOwe = 0
  let theyOwe = 0

  for (const split of splits) {
    if (split.payer_user_id === profile.id) {
      // You paid — partner owes you their share
      theyOwe += split.payee_share
    } else {
      // Partner paid — you owe your share
      youOwe += split.payer_share
    }
  }

  return { youOwe, theyOwe, net: theyOwe - youOwe }
}

export function useCreateSplit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (values: {
      transaction_id?: string
      payer_user_id: string
      total_amount: number
      split_type: 'equal' | 'percentage' | 'amount'
      payer_share: number
      payee_share: number
      note?: string
    }) => {
      const { data: { user } } = await supabase.auth.getUser()
      const { data: profile } = await supabase
        .from('profiles')
        .select('household_id')
        .eq('id', user!.id)
        .single()

      const { error } = await supabase.from('splits').insert({
        household_id: profile!.household_id as string,
        transaction_id: values.transaction_id ?? null,
        payer_user_id: values.payer_user_id,
        total_amount: values.total_amount,
        split_type: values.split_type,
        payer_share: values.payer_share,
        payee_share: values.payee_share,
        note: values.note ?? null,
        status: 'pending' as const,
        settled_at: null,
        settlement_transaction_id: null,
      })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['splits'] }),
  })
}

export function useSettleSplit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (splitId: string) => {
      const { error } = await supabase
        .from('splits')
        .update({ status: 'settled', settled_at: new Date().toISOString() })
        .eq('id', splitId)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['splits'] }),
  })
}
