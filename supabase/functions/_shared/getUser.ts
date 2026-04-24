interface AuthUser {
  id: string
  email?: string
}

export async function getUserFromToken(authHeader: string): Promise<AuthUser | null> {
  const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: {
      Authorization: authHeader,
      apikey: Deno.env.get('SUPABASE_ANON_KEY')!,
    },
  })
  if (!res.ok) return null
  return res.json() as Promise<AuthUser>
}
