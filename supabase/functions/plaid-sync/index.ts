import { corsHeaders, handleCors } from '../_shared/cors.ts'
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

    const admin = createAdminClient()

    // Get all plaid items for this user's household
    const { data: profile } = await admin
      .from('profiles')
      .select('household_id')
      .eq('id', user.id)
      .single()

    if (!profile?.household_id) {
      return new Response(JSON.stringify({ error: 'no_household' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    const { data: items } = await admin
      .from('plaid_items')
      .select('id, access_token_encrypted')
      .eq('household_id', profile.household_id)

    if (!items?.length) {
      return new Response(JSON.stringify({ synced: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    await Promise.all(
      items.map(item => syncTransactions(item.id, item.access_token_encrypted, profile.household_id, admin))
    )

    return new Response(
      JSON.stringify({ synced: items.length }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('Sync error:', err)
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
  }
})
