import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'

export function useProfile() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['profile', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user!.id)
        .single()
      if (error) throw error
      return data
    },
  })
}

export function useHousehold() {
  const { data: profile } = useProfile()
  return useQuery({
    queryKey: ['household', profile?.household_id],
    enabled: !!profile?.household_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('households')
        .select('*')
        .eq('id', profile!.household_id!)
        .single()
      if (error) throw error
      return data
    },
  })
}

export function useHouseholdMembers() {
  const { data: profile } = useProfile()
  return useQuery({
    queryKey: ['household-members', profile?.household_id],
    enabled: !!profile?.household_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('household_id', profile!.household_id!)
      if (error) throw error
      return data
    },
  })
}
