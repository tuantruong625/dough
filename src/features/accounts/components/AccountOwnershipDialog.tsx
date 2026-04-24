import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useHouseholdMembers, useProfile } from '@/features/household/hooks/useHousehold'

interface PlaidAccount {
  id: string
  name: string
  mask: string | null
  type: string
  subtype: string | null
}

interface Assignment {
  plaid_account_id: string
  owner_type: 'joint' | 'individual'
  owner_user_id: string | null
}

interface Props {
  open: boolean
  accounts: PlaidAccount[]
  institutionName: string
  onConfirm: (assignments: Assignment[]) => void
  onCancel: () => void
}

export function AccountOwnershipDialog({ open, accounts, institutionName, onConfirm, onCancel }: Props) {
  const { data: profile } = useProfile()
  const { data: members } = useHouseholdMembers()
  const partner = members?.find(m => m.id !== profile?.id)

  const [assignments, setAssignments] = useState<Record<string, Assignment>>(() =>
    Object.fromEntries(
      accounts.map(a => [a.id, {
        plaid_account_id: a.id,
        owner_type: 'individual',
        owner_user_id: profile?.id ?? null,
      }])
    )
  )

  function setOwnership(accountId: string, type: 'joint' | 'individual', userId: string | null) {
    setAssignments(prev => ({
      ...prev,
      [accountId]: { plaid_account_id: accountId, owner_type: type, owner_user_id: userId },
    }))
  }

  const accountTypeIcon = (subtype: string | null) => {
    if (subtype === 'checking' || subtype === 'chequing') return '🏦'
    if (subtype === 'savings') return '💰'
    if (subtype === 'credit card') return '💳'
    if (subtype === 'mortgage') return '🏠'
    return '📄'
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onCancel()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Who owns these accounts?</DialogTitle>
          <DialogDescription>
            Tag each {institutionName} account as joint or individual.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {accounts.map(account => {
            const assignment = assignments[account.id]
            return (
              <div key={account.id} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span>{accountTypeIcon(account.subtype)}</span>
                  <div>
                    <p className="text-sm font-medium">{account.name}</p>
                    {account.mask && (
                      <p className="text-xs text-muted-foreground">••••{account.mask}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setOwnership(account.id, 'joint', null)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      assignment.owner_type === 'joint'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    🤝 Joint
                  </button>
                  <button
                    onClick={() => setOwnership(account.id, 'individual', profile?.id ?? null)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      assignment.owner_type === 'individual' && assignment.owner_user_id === profile?.id
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    Mine ({profile?.display_name})
                  </button>
                  {partner && (
                    <button
                      onClick={() => setOwnership(account.id, 'individual', partner.id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        assignment.owner_type === 'individual' && assignment.owner_user_id === partner.id
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground hover:bg-muted/80'
                      }`}
                    >
                      {partner.display_name}'s
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex gap-2 pt-2">
          <Button variant="outline" onClick={onCancel} className="flex-1">Cancel</Button>
          <Button onClick={() => onConfirm(Object.values(assignments))} className="flex-1">
            Connect accounts
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
