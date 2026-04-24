import { useQuery } from '@tanstack/react-query'
import { format, startOfMonth, endOfMonth } from 'date-fns'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'

export interface ReportTransaction {
  id: string
  amount: number
  date: string
  is_pending: boolean
  merchant_name: string | null
  description: string | null
  category: { id: string; name: string; icon: string | null; color: string | null; budget_group: string | null } | null
}

async function fetchTransactions(startDate: string, endDate: string): Promise<ReportTransaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select('id, amount, date, is_pending, merchant_name, description, category:categories(id, name, icon, color, budget_group)')
    .eq('is_hidden', false)
    .gte('date', startDate)
    .lte('date', endDate)
    .order('date', { ascending: true })
    .limit(2000)
  if (error) throw error
  return data as unknown as ReportTransaction[]
}

export function useMonthlyReport(year: number, month: number) {
  const { user } = useAuth()
  const d = new Date(year, month - 1, 1)
  const startDate = format(startOfMonth(d), 'yyyy-MM-dd')
  const endDate   = format(endOfMonth(d),   'yyyy-MM-dd')

  return useQuery({
    queryKey: ['report', 'monthly', year, month],
    enabled: !!user,
    queryFn: () => fetchTransactions(startDate, endDate),
  })
}

export function useYearlyReport(year: number) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['report', 'yearly', year],
    enabled: !!user,
    queryFn: () => fetchTransactions(`${year}-01-01`, `${year}-12-31`),
  })
}
