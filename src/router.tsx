import { lazy, Suspense } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { AuthGuard } from '@/features/auth/components/AuthGuard'
import { AppShell } from '@/components/layout/AppShell'
import { SignInPage } from '@/features/auth/pages/SignInPage'
import { SignUpPage } from '@/features/auth/pages/SignUpPage'
import { OnboardingPage } from '@/features/household/pages/OnboardingPage'
import { InvitePartnerPage } from '@/features/household/pages/InvitePartnerPage'
import { ConnectBankPage } from '@/features/accounts/pages/ConnectBankPage'

const SharedDashboard = lazy(() =>
  import('@/features/dashboard/pages/SharedDashboard').then(m => ({ default: m.SharedDashboard }))
)
const TransactionsPage = lazy(() =>
  import('@/features/transactions/pages/TransactionsPage').then(m => ({ default: m.TransactionsPage }))
)
const BudgetsPage = lazy(() =>
  import('@/features/budgets/pages/BudgetsPage').then(m => ({ default: m.BudgetsPage }))
)
const SplitsPage = lazy(() =>
  import('@/features/splits/pages/SplitsPage').then(m => ({ default: m.SplitsPage }))
)
const SettingsPage = lazy(() =>
  import('@/features/settings/pages/SettingsPage').then(m => ({ default: m.SettingsPage }))
)
const MortgagePage = lazy(() =>
  import('@/features/mortgage/pages/MortgagePage').then(m => ({ default: m.MortgagePage }))
)
const RulesPage = lazy(() =>
  import('@/features/rules/pages/RulesPage').then(m => ({ default: m.RulesPage }))
)
const BillsPage = lazy(() =>
  import('@/features/bills/pages/BillsPage').then(m => ({ default: m.BillsPage }))
)
const ReportsPage = lazy(() =>
  import('@/features/reports/pages/ReportsPage').then(m => ({ default: m.ReportsPage }))
)

function PageLoader() {
  return (
    <div className="flex h-64 items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
    </div>
  )
}

export const router = createBrowserRouter([
  { path: '/sign-in', element: <SignInPage /> },
  { path: '/sign-up', element: <SignUpPage /> },
  {
    path: '/onboarding',
    element: <AuthGuard><OnboardingPage /></AuthGuard>,
  },
  {
    path: '/invite-partner',
    element: <AuthGuard><InvitePartnerPage /></AuthGuard>,
  },
  {
    // OAuth redirect return from RBC/TD — re-opens Plaid Link
    path: '/plaid-oauth',
    element: <AuthGuard><ConnectBankPage /></AuthGuard>,
  },
  {
    element: <AuthGuard><AppShell /></AuthGuard>,
    children: [
      {
        path: '/',
        element: <Suspense fallback={<PageLoader />}><SharedDashboard /></Suspense>,
      },
      {
        path: '/transactions',
        element: <Suspense fallback={<PageLoader />}><TransactionsPage /></Suspense>,
      },
      {
        path: '/budgets',
        element: <Suspense fallback={<PageLoader />}><BudgetsPage /></Suspense>,
      },
      {
        path: '/splits',
        element: <Suspense fallback={<PageLoader />}><SplitsPage /></Suspense>,
      },
      {
        path: '/settings',
        element: <Suspense fallback={<PageLoader />}><SettingsPage /></Suspense>,
      },
      {
        path: '/connect-bank',
        element: <AuthGuard><ConnectBankPage /></AuthGuard>,
      },
      {
        path: '/mortgage',
        element: <Suspense fallback={<PageLoader />}><MortgagePage /></Suspense>,
      },
      {
        path: '/rules',
        element: <Suspense fallback={<PageLoader />}><RulesPage /></Suspense>,
      },
      {
        path: '/bills',
        element: <Suspense fallback={<PageLoader />}><BillsPage /></Suspense>,
      },
      {
        path: '/reports',
        element: <Suspense fallback={<PageLoader />}><ReportsPage /></Suspense>,
      },
    ],
  },
])
