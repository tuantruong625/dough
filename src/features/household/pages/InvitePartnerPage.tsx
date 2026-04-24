import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { useProfile } from '../hooks/useHousehold'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

function generateCode(): string {
  return Math.random().toString(36).substring(2, 6).toUpperCase() +
    Math.random().toString(36).substring(2, 6).toUpperCase()
}

export function InvitePartnerPage() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [code, setCode] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function createInvite() {
    if (!profile?.household_id) return
    setLoading(true)
    const inviteCode = generateCode()
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 48).toISOString()

    const { error } = await supabase.from('household_invites').insert({
      household_id: profile.household_id,
      invite_code: inviteCode,
      expires_at: expiresAt,
      created_by: user!.id,
    })
    setLoading(false)
    if (!error) setCode(inviteCode)
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Invite your partner</CardTitle>
          <CardDescription>
            Share this code with your partner so they can join your household
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!code ? (
            <Button onClick={createInvite} className="w-full" disabled={loading}>
              {loading ? 'Generating...' : 'Generate invite code'}
            </Button>
          ) : (
            <>
              <div className="rounded-lg bg-muted p-4 text-center">
                <p className="mb-1 text-sm text-muted-foreground">Invite code (expires in 48h)</p>
                <Input
                  readOnly
                  value={code}
                  className="text-center text-2xl font-bold tracking-widest"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
              </div>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => navigator.clipboard.writeText(code)}
              >
                Copy code
              </Button>
              <Button onClick={createInvite} variant="ghost" className="w-full" disabled={loading}>
                Generate new code
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            className="w-full text-muted-foreground"
            onClick={() => navigate('/')}
          >
            Skip for now
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
