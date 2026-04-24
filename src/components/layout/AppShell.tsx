import { Outlet } from 'react-router-dom'
import { BottomNav } from './BottomNav'
import { Sidebar } from './Sidebar'
import { useTransactionRealtime } from '@/features/transactions/hooks/useTransactions'

export function AppShell() {
  useTransactionRealtime()
  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <div className="flex flex-1 flex-col min-w-0">
        <main className="flex-1 overflow-y-auto pb-20 md:pb-0 md:max-w-3xl md:mx-auto md:w-full">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
