import {
  Configuration,
  PlaidApi,
  PlaidEnvironments,
} from 'npm:plaid@29'

const plaidEnv = Deno.env.get('PLAID_ENV') ?? 'sandbox'

const config = new Configuration({
  basePath: PlaidEnvironments[plaidEnv as keyof typeof PlaidEnvironments],
  baseOptions: {
    headers: {
      'PLAID-CLIENT-ID': Deno.env.get('PLAID_CLIENT_ID'),
      'PLAID-SECRET': Deno.env.get('PLAID_SECRET'),
    },
  },
})

export const plaid = new PlaidApi(config)
