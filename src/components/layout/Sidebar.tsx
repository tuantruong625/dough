import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/',             label: 'Home',     icon: '🏠' },
  { to: '/transactions', label: 'Spend',    icon: '💳' },
  { to: '/budgets',      label: 'Budget',   icon: '🎯' },
  { to: '/reports',      label: 'History',  icon: '📈' },
  { to: '/splits',       label: 'Splits',   icon: '⚖️' },
  { to: '/mortgage',     label: 'Mortgage', icon: '🏡' },
  { to: '/bills',        label: 'Bills',    icon: '📅' },
  { to: '/settings',     label: 'Settings', icon: '⚙️' },
]

export function Sidebar() {
  return (
    <aside className="hidden md:flex w-56 flex-col border-r bg-background/95 backdrop-blur sticky top-0 h-screen">
      <div className="flex items-center gap-2 px-5 py-5 border-b">
        <span className="text-2xl">🥖</span>
        <span className="text-lg font-bold tracking-tight">Dough</span>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )
            }
          >
            <span className="text-base leading-none">{icon}</span>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
