import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useProfile, useHouseholdMembers } from '@/features/household/hooks/useHousehold'
import { useAccounts, useSyncTransactions } from '@/features/accounts/hooks/useAccounts'
import { useTheme } from '@/lib/theme'

const accountTypeLabel = (subtype: string | null) => {
  const map: Record<string, string> = {
    checking: 'Chequing', savings: 'Savings',
    'credit card': 'Credit Card', mortgage: 'Mortgage',
  }
  return subtype ? (map[subtype] ?? subtype) : 'Account'
}

export function SettingsPage() {
  const { data: profile } = useProfile()
  const { data: members } = useHouseholdMembers()
  const { data: accounts, isLoading: accountsLoading } = useAccounts()
  const partner = members?.find(m => m.id !== profile?.id)
  const { theme, setTheme } = useTheme()
  const sync = useSyncTransactions()

  async function signOut() {
    await supabase.auth.signOut()
  }

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-xl font-bold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm">
            <span className="text-muted-foreground">Name: </span>{profile?.display_name}
          </p>
          <p className="text-sm">
            <span className="text-muted-foreground">Partner: </span>
            {partner?.display_name ?? <span className="text-muted-foreground italic">Not linked yet</span>}
          </p>
          {!partner && (
            <Link to="/invite-partner">
              <Button variant="outline" size="sm" className="mt-1 w-full">
                Invite partner
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-base">Bank Accounts</CardTitle>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => sync.mutate()}
              disabled={sync.isPending}
            >
              {sync.isPending ? 'Syncing…' : 'Sync'}
            </Button>
            <Link to="/connect-bank">
              <Button size="sm" variant="outline">+ Add</Button>
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {accountsLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : accounts && accounts.length > 0 ? (
            <div className="space-y-2">
              {accounts.map(account => (
                <div key={account.id} className="flex items-center justify-between rounded-lg border p-2.5">
                  <div>
                    <p className="text-sm font-medium">{account.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {accountTypeLabel(account.account_subtype)}
                      {account.mask ? ` ••••${account.mask}` : ''}
                    </p>
                  </div>
                  <Badge variant={account.owner_type === 'joint' ? 'default' : 'secondary'}>
                    {account.owner_type === 'joint' ? 'Joint' : 'Individual'}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-4 text-center">
              <p className="text-sm text-muted-foreground mb-3">
                No accounts connected yet. Link RBC, TD, and other Canadian banks.
              </p>
              <Link to="/connect-bank">
                <Button className="w-full">Connect your first account</Button>
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Tools</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 p-2">
          {[
            { to: '/splits',   label: 'Splits',   icon: '⚖️', desc: 'Shared expense settlement' },
            { to: '/mortgage', label: 'Mortgage', icon: '🏡', desc: 'Amortization & prepayment' },
            { to: '/bills',    label: 'Bills',    icon: '📅', desc: 'Recurring subscriptions' },
            { to: '/rules',    label: 'Rules',    icon: '📊', desc: 'Automated financial rules' },
          ].map(({ to, label, icon, desc }) => (
            <Link key={to} to={to}>
              <div className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-muted transition-colors">
                <span className="text-xl leading-none">{icon}</span>
                <div>
                  <p className="text-sm font-medium">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
              </div>
            </Link>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center justify-between p-4">
          <div>
            <p className="text-sm font-medium">Dark mode</p>
            <p className="text-xs text-muted-foreground">
              {theme === 'system' ? 'Following system' : theme === 'dark' ? 'On' : 'Off'}
            </p>
          </div>
          <Switch
            checked={theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)}
            onCheckedChange={checked => setTheme(checked ? 'dark' : 'light')}
          />
        </CardContent>
      </Card>

      <Button variant="destructive" className="w-full" onClick={signOut}>
        Sign out
      </Button>
    </div>
  )
}
