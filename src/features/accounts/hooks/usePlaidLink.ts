import { useState, useCallback } from 'react'
import { usePlaidLink as usePlaidLinkSDK } from 'react-plaid-link'
import { supabase } from '@/lib/supabase'

interface UsePlaidLinkOptions {
  token: string | null
  onSuccess: (publicToken: string, institutionName: string, institutionId: string) => void
}

export function useLinkToken() {
  const [linkToken, setLinkToken] = useState<string | null>(() =>
    sessionStorage.getItem('plaid_link_token')
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLinkToken = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const session = await supabase.auth.getSession()
      const accessToken = session.data.session?.access_token
      if (!accessToken) throw new Error('Not authenticated')

      const { data, error: fnErr } = await supabase.functions.invoke('plaid-create-link-token', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (fnErr) {
        const body = await (fnErr as { context?: Response }).context?.json?.().catch(() => null)
        throw new Error(body?.error ?? fnErr.message)
      }
      const token: string = data.link_token
      sessionStorage.setItem('plaid_link_token', token)
      setLinkToken(token)
      return token
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create link token')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  return { linkToken, loading, error, fetchLinkToken }
}

export function useConnectBank({ token, onSuccess }: UsePlaidLinkOptions) {
  const isOAuthRedirect = window.location.search.includes('oauth_state_id')
  const effectiveToken = isOAuthRedirect
    ? sessionStorage.getItem('plaid_link_token')
    : token

  const { open, ready } = usePlaidLinkSDK({
    token: effectiveToken,
    receivedRedirectUri: isOAuthRedirect ? window.location.href : undefined,
    onSuccess: (publicToken, metadata) => {
      sessionStorage.removeItem('plaid_link_token')
      const institutionName = metadata.institution?.name ?? 'Unknown Bank'
      const institutionId = metadata.institution?.institution_id ?? ''
      onSuccess(publicToken, institutionName, institutionId)
    },
    onExit: () => {
      sessionStorage.removeItem('plaid_link_token')
    },
  })

  return { open, ready }
}
