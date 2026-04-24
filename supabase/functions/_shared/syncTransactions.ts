import { plaid } from './plaidClient.ts'

// Maps Plaid legacy category strings to our category names (subcategory checked first).
const PLAID_CATEGORY_MAP: Record<string, string> = {
  'Restaurants': 'Dining Out', 'Fast Food': 'Dining Out', 'Food and Drink': 'Dining Out',
  'Coffee Shop': 'Coffee',
  'Bar': 'Alcohol & Bars', 'Nightlife': 'Alcohol & Bars',
  'Groceries': 'Groceries', 'Supermarkets and Groceries': 'Groceries',
  'Taxi': 'Transportation', 'Ride Share': 'Transportation', 'Gas Stations': 'Transportation',
  'Parking': 'Transportation', 'Public Transportation Services': 'Transportation', 'Transportation': 'Transportation',
  'Airlines and Aviation Services': 'Travel', 'Hotels and Motels': 'Travel',
  'Lodging': 'Travel', 'Car Rental': 'Travel', 'Travel': 'Travel',
  'Pharmacies': 'Healthcare', 'Doctors': 'Healthcare', 'Dentists': 'Healthcare',
  'Hospitals, Clinics and Medical Centers': 'Healthcare', 'Healthcare': 'Healthcare',
  'Gyms and Fitness Centers': 'Fitness', 'Sports': 'Fitness',
  'Department Stores': 'Shopping', 'Clothing and Accessories': 'Shopping',
  'Electronics': 'Shopping', 'Online Marketplaces': 'Shopping', 'Shops': 'Shopping',
  'Arts and Entertainment': 'Entertainment', 'Movies': 'Entertainment',
  'Music': 'Entertainment', 'Games': 'Entertainment', 'Amusement': 'Entertainment',
  'Utilities': 'Utilities', 'Internet Services': 'Internet', 'Telephone Services': 'Phone',
  'Cable': 'Subscriptions', 'Streaming Services': 'Subscriptions', 'Software': 'Subscriptions',
  'Insurance': 'Insurance',
  'Mortgages and Rent': 'Housing', 'Rent': 'Housing', 'Home': 'Housing',
  'Transfer': 'Transfers', 'Credit Card': 'Transfers', 'Payment': 'Transfers',
  'Personal Care': 'Personal Care', 'Hair and Beauty': 'Personal Care',
  'Gifts': 'Gifts',
}

// Merchant/description keyword patterns → category name (ordered most-specific first).
const MERCHANT_PATTERNS: Array<[RegExp, string]> = [
  [/starbucks|tim horton|second cup|coffee/i,          'Coffee'],
  [/mcdonald|kfc|burger king|wendy|pizza|restaurant|doordash|skip the dishes|uber eats/i, 'Dining Out'],
  [/loblaws|metro grocer|superstore|sobeys|whole foods|trader joe|instacart|grocery|supermarket/i, 'Groceries'],
  [/united air|air canada|westjet|delta.*air|airline|airport|hotel|marriott|hilton|airbnb|vrbo/i, 'Travel'],
  [/uber|lyft|taxi|transit|parking|gas station|petro|shell|esso/i,    'Transportation'],
  [/climbing|equinox|goodlife|planet fitness|crossfit|yoga|bicycle shop|bike shop|\bgym\b/i, 'Fitness'],
  [/netflix|spotify|disney|hulu|apple music|amazon prime|subscription/i, 'Subscriptions'],
  [/amazon|walmart|costco|target|best buy|apple store|sparkfun/i,     'Shopping'],
  [/hydro|enbridge|utility|electric|water bill/i,                      'Utilities'],
  [/rogers|bell canada|telus|fido|phone/i,                             'Phone'],
  [/internet/i,                                                         'Internet'],
  [/salon|spa\b|beauty|barber/i,                                        'Personal Care'],
  [/pharmacy|shoppers drug|rexall|london drugs|medical|dental|clinic|hospital/i, 'Healthcare'],
  [/credit card.*payment|automatic payment|e-transfer|interac|cd deposit|intrst pymnt|gusto pay|payroll|ach.*credit/i, 'Transfers'],
]

function resolveCategoryId(
  plaidCategories: string[] | null | undefined,
  merchantName: string | null | undefined,
  description: string | null | undefined,
  nameToId: Map<string, string>,
): string | null {
  // 1. Try Plaid category array (subcategory first)
  if (plaidCategories?.length) {
    for (const segment of [...plaidCategories].reverse()) {
      const name = PLAID_CATEGORY_MAP[segment]
      if (name) {
        const id = nameToId.get(name)
        if (id) return id
      }
    }
  }

  // 2. Fall back to merchant name / description keyword matching
  const text = merchantName ?? description ?? ''
  for (const [pattern, categoryName] of MERCHANT_PATTERNS) {
    if (pattern.test(text)) {
      const id = nameToId.get(categoryName)
      if (id) return id
    }
  }

  return null
}

// deno-lint-ignore no-explicit-any
export async function syncTransactions(plaidItemId: string, accessToken: string, householdId: string, admin: any) {
  const { data: item } = await admin
    .from('plaid_items')
    .select('cursor')
    .eq('id', plaidItemId)
    .single()

  // Fetch household categories once for the whole sync
  const { data: categories } = await admin
    .from('categories')
    .select('id, name')
    .or(`household_id.eq.${householdId},is_system.eq.true`)

  const nameToId = new Map<string, string>(
    (categories ?? []).map((c: { id: string; name: string }) => [c.name, c.id])
  )

  let cursor = item?.cursor ?? undefined
  let hasMore = true

  while (hasMore) {
    const response = await plaid.transactionsSync({
      access_token: accessToken,
      cursor,
      count: 500,
    })

    const { added, modified, removed, next_cursor, has_more } = response.data

    const { data: accounts } = await admin
      .from('accounts')
      .select('id, plaid_account_id, owner_type')
      .eq('plaid_item_id', plaidItemId)

    const accountMap = new Map(
      accounts?.map((a: { plaid_account_id: string; id: string; owner_type: string }) => [a.plaid_account_id, a]) ?? []
    )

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
          category_id: resolveCategoryId(tx.category, tx.merchant_name, tx.name, nameToId),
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

    for (const tx of modified) {
      const { data: existing } = await admin
        .from('transactions')
        .select('category_override')
        .eq('plaid_transaction_id', tx.transaction_id)
        .single()

      const categoryUpdate = existing?.category_override
        ? {}
        : { category_id: resolveCategoryId(tx.category, tx.merchant_name, tx.name, nameToId) }

      await admin
        .from('transactions')
        .update({
          amount: tx.amount,
          is_pending: tx.pending,
          merchant_name: tx.merchant_name ?? null,
          description: tx.name,
          plaid_category: tx.category ?? null,
          ...categoryUpdate,
        })
        .eq('plaid_transaction_id', tx.transaction_id)
    }

    for (const tx of removed) {
      await admin.from('transactions').update({ is_hidden: true }).eq('plaid_transaction_id', tx.transaction_id)
    }

    cursor = next_cursor
    hasMore = has_more
  }

  await admin
    .from('plaid_items')
    .update({ cursor, last_sync_at: new Date().toISOString(), status: 'active' })
    .eq('id', plaidItemId)
}
