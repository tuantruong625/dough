import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '@/features/household/hooks/useHousehold'

const ONBOARDING_PATHS = ['/onboarding', '/invite-partner', '/sign-in', '/sign-up']

interface AuthGuardProps {
  children: React.ReactNode
}

export function AuthGuard({ children }: AuthGuardProps) {
  const { user, loading } = useAuth()
  const { data: profile, isLoading: profileLoading } = useProfile()
  const location = useLocation()

  if (loading || (user && profileLoading)) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/sign-in" replace />
  }

  const needsOnboarding = profile && !profile.household_id
  const onOnboardingPath = ONBOARDING_PATHS.includes(location.pathname)

  if (needsOnboarding && !onOnboardingPath) {
    return <Navigate to="/onboarding" replace />
  }

  return <>{children}</>
}
