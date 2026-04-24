import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'

export interface TransactionWithJoins {
  id: string
  household_id: string
  account_id: string
  plaid_transaction_id: string | null
  amount: number
  currency: string
  date: string
  authorized_date: string | null
  merchant_name: string | null
  description: string | null
  plaid_category: string[] | null
  category_id: string | null
  category_override: boolean
  tag: 'joint' | 'individual' | null
  notes: string | null
  is_pending: boolean
  is_recurring: boolean
  recurring_id: string | null
  is_hidden: boolean
  created_at: string
  updated_at: string
  account: { id: string; name: string; mask: string | null; owner_type: string; owner_user_id: string | null } | null
  category: { id: string; name: string; icon: string | null; color: string | null; budget_group: string | null } | null
}

interface TransactionFilters {
  view: 'all' | 'joint' | 'individual'
  categoryId?: string
  accountId?: string
  startDate?: string
  endDate?: string
  search?: string
  txType?: 'expense' | 'income'
  amountMin?: number
  amountMax?: number
}

export function useTransactions(filters: TransactionFilters = { view: 'all' }) {
  const { user } = useAuth()
  const qc = useQueryClient()

  const query = useQuery({
    queryKey: ['transactions', filters],
    enabled: !!user,
    queryFn: async () => {
      let q = supabase
        .from('transactions')
        .select(`
          *,
          account:accounts(id, name, mask, owner_type, owner_user_id),
          category:categories(id, name, icon, color, budget_group)
        `)
        .eq('is_hidden', false)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200)

      if (filters.view === 'joint') q = q.eq('tag', 'joint')
      if (filters.view === 'individual') q = q.eq('tag', 'individual')
      if (filters.categoryId) q = q.eq('category_id', filters.categoryId)
      if (filters.accountId) q = q.eq('account_id', filters.accountId)
      if (filters.startDate) q = q.gte('date', filters.startDate)
      if (filters.endDate) q = q.lte('date', filters.endDate)
      if (filters.txType === 'expense') q = q.gt('amount', 0)
      if (filters.txType === 'income') q = q.lt('amount', 0)
      if (filters.amountMin != null) q = q.gte('amount', filters.amountMin)
      if (filters.amountMax != null) q = q.lte('amount', filters.amountMax)
      if (filters.search) {
        q = q.or(`merchant_name.ilike.%${filters.search}%,description.ilike.%${filters.search}%`)
      }

      const { data, error } = await q
      if (error) throw error
      return data as unknown as TransactionWithJoins[]
    },
  })

  return query
}

export function useTransactionRealtime() {
  const { user } = useAuth()
  const qc = useQueryClient()

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel('transactions-changes')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'transactions',
      }, () => {
        qc.invalidateQueries({ queryKey: ['transactions'] })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user, qc])
}

export function useUpdateTransaction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; category_id?: string; tag?: 'joint' | 'individual'; notes?: string }) => {
      const { data, error } = await supabase
        .from('transactions')
        .update({ ...updates, ...(updates.category_id ? { category_override: true } : {}) })
        .eq('id', id)
        .select()
        .single()
      if (error) throw error
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['budgets'] })
    },
  })
}
