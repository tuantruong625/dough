import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const createSchema = z.object({ householdName: z.string().min(2) })
const joinSchema = z.object({ inviteCode: z.string().length(8, 'Code must be 8 characters') })

type CreateValues = z.infer<typeof createSchema>
type JoinValues = z.infer<typeof joinSchema>

export function OnboardingPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'choose' | 'create' | 'join'>('choose')
  const [error, setError] = useState<string | null>(null)

  const createForm = useForm<CreateValues>({ resolver: zodResolver(createSchema) })
  const joinForm = useForm<JoinValues>({ resolver: zodResolver(joinSchema) })

  async function onCreate(values: CreateValues) {
    setError(null)
    const { data, error: rpcErr } = await supabase.rpc('create_household', { p_name: values.householdName })
    if (rpcErr || !data?.success) {
      setError(data?.error === 'already_in_household' ? 'You already have a household'
        : rpcErr?.message ?? 'Failed to create household')
      return
    }
    navigate('/invite-partner')
  }

  async function onJoin(values: JoinValues) {
    setError(null)
    const { data, error } = await supabase.rpc('accept_household_invite', {
      p_invite_code: values.inviteCode.toUpperCase(),
    })
    if (error || !data?.success) {
      const msg = data?.error === 'invalid_or_expired' ? 'Invalid or expired invite code'
        : data?.error === 'already_in_household' ? 'You are already in a household'
        : error?.message ?? 'Something went wrong'
      setError(msg)
      return
    }
    navigate('/')
  }

  if (mode === 'choose') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-4">
        <div className="text-center">
          <div className="mb-2 text-5xl">🍞</div>
          <h1 className="text-2xl font-bold">Welcome to dough</h1>
          <p className="mt-1 text-muted-foreground">Set up your household to get started</p>
        </div>
        <div className="flex w-full max-w-sm flex-col gap-3">
          <Button onClick={() => setMode('create')} size="lg">Create a new household</Button>
          <Button onClick={() => setMode('join')} variant="outline" size="lg">
            Join with an invite code
          </Button>
        </div>
      </div>
    )
  }

  if (mode === 'create') {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Name your household</CardTitle>
            <CardDescription>This is how your shared space will be labelled</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createForm.handleSubmit(onCreate)} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Household name</Label>
                <Input placeholder="e.g. The Smith House" {...createForm.register('householdName')} />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <div className="flex gap-2">
                <Button variant="outline" type="button" onClick={() => setMode('choose')}>Back</Button>
                <Button type="submit" className="flex-1" disabled={createForm.formState.isSubmitting}>
                  Create household
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Enter invite code</CardTitle>
          <CardDescription>Your partner should have sent you an 8-character code</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={joinForm.handleSubmit(onJoin)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Invite code</Label>
              <Input
                placeholder="ABCD1234"
                className="uppercase tracking-widest"
                {...joinForm.register('inviteCode')}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => setMode('choose')}>Back</Button>
              <Button type="submit" className="flex-1" disabled={joinForm.formState.isSubmitting}>
                Join household
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
