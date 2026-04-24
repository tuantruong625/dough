import { useState } from 'react'
import { toast } from 'sonner'
import { useSplits, useRunningBalance, useSettleSplit, type SplitWithDetails } from '../hooks/useSplits'
import { SplitForm } from '../components/SplitForm'
import { useProfile, useHouseholdMembers } from '@/features/household/hooks/useHousehold'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { formatCurrency, formatShortDate } from '@/lib/format'

function BalanceBanner({ youOwe, theyOwe, net, partnerName }: {
  youOwe: number
  theyOwe: number
  net: number
  partnerName: string
}) {
  if (net === 0) {
    return (
      <div className="rounded-xl bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 p-4 text-center">
        <p className="text-2xl mb-1">🎉</p>
        <p className="font-semibold text-green-700 dark:text-green-300">You're all settled up!</p>
      </div>
    )
  }

  const isOwed = net > 0
  return (
    <div className={`rounded-xl border p-4 ${isOwed ? 'bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800' : 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800'}`}>
      <p className="text-sm text-muted-foreground mb-1">
        {isOwed ? `${partnerName} owes you` : `You owe ${partnerName}`}
      </p>
      <p className={`text-3xl font-bold ${isOwed ? 'text-blue-700 dark:text-blue-300' : 'text-amber-700 dark:text-amber-300'}`}>
        {formatCurrency(Math.abs(net))}
      </p>
      <div className="mt-2 flex gap-3 text-xs text-muted-foreground">
        <span>You owe: {formatCurrency(youOwe)}</span>
        <span>·</span>
        <span>They owe: {formatCurrency(theyOwe)}</span>
      </div>
    </div>
  )
}

function SplitCard({ split, currentUserId, onSettle }: {
  split: SplitWithDetails
  currentUserId: string
  onSettle: () => void
}) {
  const iPaid = split.payer_user_id === currentUserId
  const label = split.transaction?.merchant_name
    ?? split.transaction?.description
    ?? split.note
    ?? 'Split expense'

  return (
    <div className="rounded-xl border bg-card p-3.5">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="text-sm font-medium truncate">{label}</p>
            {split.status === 'settled' && (
              <Badge variant="secondary" className="text-xs shrink-0">Settled</Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {split.transaction?.date ? formatShortDate(split.transaction.date) : formatShortDate(split.created_at)}
            {' · '}
            {iPaid
              ? `You paid ${formatCurrency(split.total_amount)}, they owe ${formatCurrency(split.payee_share)}`
              : `They paid ${formatCurrency(split.total_amount)}, you owe ${formatCurrency(split.payer_share)}`
            }
          </p>
          {split.note && split.transaction && (
            <p className="text-xs text-muted-foreground mt-0.5 italic">"{split.note}"</p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className={`text-sm font-semibold ${iPaid ? 'text-blue-600' : 'text-amber-600'}`}>
            {iPaid ? `+${formatCurrency(split.payee_share)}` : `-${formatCurrency(split.payer_share)}`}
          </p>
          {split.status === 'pending' && (
            <button
              onClick={onSettle}
              className="mt-1 text-xs text-primary underline-offset-2 hover:underline"
            >
              Settle
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function SplitsPage() {
  const { data: profile } = useProfile()
  const { data: members } = useHouseholdMembers()
  const partner = members?.find(m => m.id !== profile?.id)

  const { data: pendingSplits, isLoading: pendingLoading } = useSplits('pending')
  const { data: settledSplits, isLoading: settledLoading } = useSplits('settled')
  const { youOwe, theyOwe, net } = useRunningBalance()
  const settle = useSettleSplit()

  const [formOpen, setFormOpen] = useState(false)

  async function handleSettle(splitId: string) {
    await settle.mutateAsync(splitId)
    toast.success('Marked as settled')
  }

  return (
    <div className="flex flex-col">
      {/* Header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">Splits</h1>
          <Button size="sm" onClick={() => setFormOpen(true)}>+ Log split</Button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Balance banner */}
        {!pendingLoading && profile && (
          <BalanceBanner
            youOwe={youOwe}
            theyOwe={theyOwe}
            net={net}
            partnerName={partner?.display_name ?? 'Partner'}
          />
        )}

        {/* Splits list */}
        <Tabs defaultValue="pending">
          <TabsList className="w-full">
            <TabsTrigger value="pending" className="flex-1">
              Pending {pendingSplits && pendingSplits.length > 0 && `(${pendingSplits.length})`}
            </TabsTrigger>
            <TabsTrigger value="settled" className="flex-1">History</TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-3 space-y-2">
            {pendingLoading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)
            ) : !pendingSplits || pendingSplits.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-4xl mb-3">⚖️</p>
                <p className="font-medium">No pending splits</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Log a split whenever you share an expense.
                </p>
              </div>
            ) : (
              pendingSplits.map(split => (
                <SplitCard
                  key={split.id}
                  split={split}
                  currentUserId={profile?.id ?? ''}
                  onSettle={() => handleSettle(split.id)}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="settled" className="mt-3 space-y-2">
            {settledLoading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)
            ) : !settledSplits || settledSplits.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-muted-foreground">No settled splits yet.</p>
              </div>
            ) : (
              settledSplits.map(split => (
                <SplitCard
                  key={split.id}
                  split={split}
                  currentUserId={profile?.id ?? ''}
                  onSettle={() => {}}
                />
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>

      <SplitForm open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  )
}
