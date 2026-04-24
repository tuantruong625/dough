import { corsHeaders, handleCors } from '../_shared/cors.ts'
import { plaid } from '../_shared/plaidClient.ts'
import { createAdminClient } from '../_shared/supabaseAdmin.ts'
import { getUserFromToken } from '../_shared/getUser.ts'
import { syncTransactions } from '../_shared/syncTransactions.ts'

Deno.serve(async (req) => {
  const corsResponse = handleCors(req)
  if (corsResponse) return corsResponse

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response('Unauthorized', { status: 401 })

    const user = await getUserFromToken(authHeader)
    if (!user) return new Response('Unauthorized', { status: 401 })

    const { public_token, institution_name, institution_id, account_assignments } =
      await req.json() as {
        public_token: string
        institution_name: string
        institution_id: string
        account_assignments: Array<{
          plaid_account_id: string
          owner_type: 'joint' | 'individual'
          owner_user_id: string | null
        }>
      }

    // Exchange public token for access token
    const exchangeRes = await plaid.itemPublicTokenExchange({ public_token })
    const { access_token, item_id } = exchangeRes.data

    // Get profile to find household
    const admin = createAdminClient()
    const { data: profile } = await admin
      .from('profiles')
      .select('household_id')
      .eq('id', user.id)
      .single()

    if (!profile?.household_id) {
      return new Response(
        JSON.stringify({ error: 'no_household' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Fetch accounts from Plaid
    const accountsRes = await plaid.accountsGet({ access_token })
    const plaidAccounts = accountsRes.data.accounts

    const { data: plaidItem, error: itemErr } = await admin
      .from('plaid_items')
      .insert({
        household_id: profile.household_id,
        owner_user_id: user.id,
        plaid_item_id: item_id,
        plaid_institution_id: institution_id,
        institution_name,
        access_token_encrypted: access_token,
      })
      .select()
      .single()

    if (itemErr || !plaidItem) {
      return new Response(
        JSON.stringify({ error: itemErr?.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const assignmentMap = new Map(
      account_assignments.map(a => [a.plaid_account_id, a])
    )

    const accountRows = plaidAccounts.map(a => {
      const assignment = assignmentMap.get(a.account_id)
      return {
        household_id: profile.household_id,
        plaid_item_id: plaidItem.id,
        plaid_account_id: a.account_id,
        owner_type: assignment?.owner_type ?? 'individual',
        owner_user_id: assignment?.owner_user_id ?? user.id,
        account_type: a.type,
        account_subtype: a.subtype ?? null,
        name: a.name,
        mask: a.mask ?? null,
        current_balance: a.balances.current ?? null,
        available_balance: a.balances.available ?? null,
        currency: a.balances.iso_currency_code ?? 'CAD',
      }
    })

    const { error: accErr } = await admin.from('accounts').insert(accountRows)
    if (accErr) {
      return new Response(
        JSON.stringify({ error: accErr.message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Kick off initial transaction sync so data appears immediately
    await syncTransactions(plaidItem.id, access_token, profile.household_id, admin)

    return new Response(
      JSON.stringify({ success: true, item_id }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
