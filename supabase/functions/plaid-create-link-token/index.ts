import { corsHeaders, handleCors } from '../_shared/cors.ts'
import { plaid } from '../_shared/plaidClient.ts'
import { getUserFromToken } from '../_shared/getUser.ts'
import { CountryCode, Products } from 'npm:plaid@29'

Deno.serve(async (req) => {
  const corsResponse = handleCors(req)
  if (corsResponse) return corsResponse

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response('Unauthorized', { status: 401 })

    const user = await getUserFromToken(authHeader)
    if (!user) return new Response('Unauthorized', { status: 401 })

    const response = await plaid.linkTokenCreate({
      user: { client_user_id: user.id },
      client_name: 'Dough',
      products: [Products.Transactions],
      country_codes: [CountryCode.Ca],
      language: 'en',
    })

    return new Response(
      JSON.stringify({ link_token: response.data.link_token }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err: unknown) {
    // Extract Plaid API error details if available
    const plaidError = (err as { response?: { data?: unknown } })?.response?.data
    const message = plaidError
      ? JSON.stringify(plaidError)
      : err instanceof Error ? err.message : String(err)

    console.error('plaid-create-link-token error:', message)

    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
