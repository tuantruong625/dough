import { createAdminClient } from '../_shared/supabaseAdmin.ts'
import { plaid } from '../_shared/plaidClient.ts'

// Webhook codes that trigger a transaction sync
const SYNC_TRIGGERS = new Set([
  'INITIAL_UPDATE',
  'HISTORICAL_UPDATE',
  'DEFAULT_UPDATE',
  'TRANSACTIONS_REMOVED',
])

Deno.serve(async (req) => {
  try {
    const body = await req.json()
    const { webhook_type, webhook_code, item_id } = body

    // Verify webhook JWT from Plaid
    const plaidVerification = req.headers.get('plaid-verification')
    if (!plaidVerification) {
      return new Response('Missing verification header', { status: 400 })
    }

    // TODO: verify plaidVerification JWT using Plaid JWKS
    // For sandbox, verification can be skipped but should be added before production

    if (webhook_type !== 'TRANSACTIONS' || !SYNC_TRIGGERS.has(webhook_code)) {
      return new Response('OK', { status: 200 })
    }

    // Look up the plaid item to get household context
    const admin = createAdminClient()
    const { data: plaidItem } = await admin
      .from('plaid_items')
      .select('id, household_id, access_token_encrypted')
      .eq('plaid_item_id', item_id)
      .single()

    if (!plaidItem) return new Response('Item not found', { status: 404 })

    // Trigger sync inline (for low volume; move to queue for scale)
    await syncTransactions(plaidItem.id, plaidItem.access_token_encrypted, plaidItem.household_id, admin)

    return new Response('OK', { status: 200 })
  } catch (err) {
    console.error('Webhook error:', err)
    return new Response('Error', { status: 500 })
  }
})

async function syncTransactions(
  plaidItemId: string,
  accessToken: string,
  householdId: string,
  // deno-lint-ignore no-explicit-any
  admin: any
) {
  // Get cursor from DB
  const { data: item } = await admin
    .from('plaid_items')
    .select('cursor')
    .eq('id', plaidItemId)
    .single()

  let cursor = item?.cursor ?? undefined
  let hasMore = true

  while (hasMore) {
    const response = await plaid.transactionsSync({
      access_token: accessToken,
      cursor,
      count: 500,
    })

    const { added, modified, removed, next_cursor, has_more } = response.data

    // Get account mapping
    const { data: accounts } = await admin
      .from('accounts')
      .select('id, plaid_account_id, owner_type, owner_user_id')
      .eq('plaid_item_id', plaidItemId)

    const accountMap = new Map(accounts?.map((a: { plaid_account_id: string; id: string; owner_type: string }) => [a.plaid_account_id, a]) ?? [])

    // Upsert added transactions
    if (added.length > 0) {
      const rows = added.map((tx) => {
        const account = accountMap.get(tx.account_id) as { id: string; owner_type: string } | undefined
        return {
          household_id: householdId,
          account_id: account?.id,
          plaid_transaction_id: tx.transaction_id,
          amount: tx.amount,
          currency: tx.iso_currency_code ?? 'CAD',
          date: tx.date,
          authorized_date: tx.authorized_date ?? null,
          merchant_name: tx.merchant_name ?? null,
          description: tx.name,
          plaid_category: tx.category ?? null,
          tag: account?.owner_type === 'joint' ? 'joint' : 'individual',
          is_pending: tx.pending,
        }
      }).filter(r => r.account_id)

      if (rows.length > 0) {
        await admin.from('transactions').upsert(rows, {
          onConflict: 'plaid_transaction_id',
          ignoreDuplicates: false,
        })
      }
    }

    // Update modified transactions
    for (const tx of modified) {
      await admin
        .from('transactions')
        .update({
          amount: tx.amount,
          is_pending: tx.pending,
          merchant_name: tx.merchant_name ?? null,
          description: tx.name,
        })
        .eq('plaid_transaction_id', tx.transaction_id)
    }

    // Soft-delete removed transactions
    for (const tx of removed) {
      await admin
        .from('transactions')
        .update({ is_hidden: true })
        .eq('plaid_transaction_id', tx.transaction_id)
    }

    cursor = next_cursor
    hasMore = has_more
  }

  // Save updated cursor and last sync time
  await admin
    .from('plaid_items')
    .update({ cursor, last_sync_at: new Date().toISOString(), status: 'active' })
    .eq('id', plaidItemId)
}
