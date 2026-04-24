import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useLinkToken, useConnectBank } from '../hooks/usePlaidLink'
import { useExchangePlaidToken } from '../hooks/useAccounts'
import { AccountOwnershipDialog } from '../components/AccountOwnershipDialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

interface PendingConnection {
  publicToken: string
  institutionName: string
  institutionId: string
  accounts: Array<{ id: string; name: string; mask: string | null; type: string; subtype: string | null }>
}

export function ConnectBankPage() {
  const navigate = useNavigate()
  const { linkToken, loading: tokenLoading, error: tokenError, fetchLinkToken } = useLinkToken()
  const exchange = useExchangePlaidToken()
  const [pending, setPending] = useState<PendingConnection | null>(null)

  const { open, ready } = useConnectBank({
    token: linkToken,
    onSuccess: (publicToken, institutionName, institutionId) => {
      setPending({ publicToken, institutionName, institutionId, accounts: [] })
    },
  })

  // On OAuth redirect return, open Link automatically once ready
  useEffect(() => {
    if (window.location.search.includes('oauth_state_id') && ready) {
      open()
    }
  }, [ready, open])

  async function handleConnect() {
    let token = linkToken
    if (!token) {
      token = await fetchLinkToken()
    }
    if (token) open()
  }

  async function handleOwnershipConfirm(assignments: Array<{
    plaid_account_id: string
    owner_type: 'joint' | 'individual'
    owner_user_id: string | null
  }>) {
    if (!pending) return
    try {
      await exchange.mutateAsync({
        public_token: pending.publicToken,
        institution_name: pending.institutionName,
        institution_id: pending.institutionId,
        account_assignments: assignments,
      })
      toast.success(`${pending.institutionName} connected successfully`)
      navigate('/settings')
    } catch {
      toast.error('Failed to connect bank. Please try again.')
    }
    setPending(null)
  }

  return (
    <div className="space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold">Connect a bank</h1>
        <p className="text-sm text-muted-foreground">
          Securely connect via Plaid. Supports RBC, TD, and most Canadian banks.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col items-center gap-4 text-center">
            <span className="text-4xl">🏦</span>
            <div>
              <p className="font-medium">Connect your bank account</p>
              <p className="mt-1 text-sm text-muted-foreground">
                RBC and TD use a secure bank redirect (OAuth). You'll be sent to your bank's
                website to approve access, then returned here.
              </p>
            </div>
            <Button
              onClick={handleConnect}
              disabled={tokenLoading}
              className="w-full"
              size="lg"
            >
              {tokenLoading ? 'Preparing...' : 'Connect bank account'}
            </Button>
            {tokenError && <p className="text-sm text-destructive">{tokenError}</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="text-3xl">📄</span>
            <div>
              <p className="font-medium">Import via CSV</p>
              <p className="mt-1 text-sm text-muted-foreground">
                For Amex Canada or any account Plaid can't connect to, download a CSV from your
                bank and import it here.
              </p>
            </div>
            <Button variant="outline" className="w-full" disabled>
              Import CSV (coming soon)
            </Button>
          </div>
        </CardContent>
      </Card>

      {pending && (
        <AccountOwnershipDialog
          open={true}
          accounts={pending.accounts}
          institutionName={pending.institutionName}
          onConfirm={handleOwnershipConfirm}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  )
}
