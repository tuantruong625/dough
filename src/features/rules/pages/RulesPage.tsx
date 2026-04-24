import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { useFinancialRules, useToggleRule, useUpdateRuleConfig, useEvaluatedRules } from '../hooks/useRules'
import { RULE_META, type RuleKey, type RuleStatus } from '../lib/evaluators'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

const STATUS_STYLES: Record<RuleStatus, string> = {
  pass: 'bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800',
  warn: 'bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800',
  fail: 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800',
}

const STATUS_DOT: Record<RuleStatus, string> = {
  pass: 'bg-green-500',
  warn: 'bg-yellow-500',
  fail: 'bg-red-500',
}

const configSchema = z.object({
  gross_monthly_income: z.number().min(0).optional(),
  target_months: z.number().min(1).max(24).optional(),
  savings_rate_target: z.number().min(1).max(100).optional(),
  dti_threshold: z.number().min(1).max(100).optional(),
  housing_ratio_threshold: z.number().min(1).max(100).optional(),
})
type ConfigValues = z.infer<typeof configSchema>

export function RulesPage() {
  const { data: rules } = useFinancialRules()
  const evaluated = useEvaluatedRules()
  const toggle = useToggleRule()
  const updateConfig = useUpdateRuleConfig()
  const [editingConfig, setEditingConfig] = useState(false)

  const enabledKeys = new Set(rules?.filter(r => r.is_enabled).map(r => r.rule_key) ?? [])
  const firstRule = rules?.[0]

  const { register, handleSubmit } = useForm<ConfigValues>({
    resolver: zodResolver(configSchema),
    defaultValues: firstRule?.config as ConfigValues ?? {},
  })

  async function onConfigSave(values: ConfigValues) {
    if (!rules?.length) return
    const configPayload = Object.fromEntries(
      Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== 0)
    )
    for (const rule of rules) {
      await updateConfig.mutateAsync({ id: rule.id, config: { ...((rule.config as ConfigValues) ?? {}), ...configPayload } })
    }
    toast.success('Settings saved')
    setEditingConfig(false)
  }

  async function handleToggle(key: RuleKey, checked: boolean) {
    await toggle.mutateAsync({ ruleKey: key, enabled: checked })
  }

  const evaluatedMap = new Map(evaluated.map(e => [e.rule.rule_key, e.result]))

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Financial Rules</h1>
        <Button variant="outline" size="sm" onClick={() => setEditingConfig(!editingConfig)}>
          {editingConfig ? 'Cancel' : 'Settings'}
        </Button>
      </div>

      {editingConfig && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Rule Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onConfigSave)} className="space-y-3">
              <div className="space-y-1">
                <Label>Gross monthly income ($)</Label>
                <Input type="number" step="100" placeholder="e.g. 8000" {...register('gross_monthly_income')} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Emergency fund (months)</Label>
                  <Input type="number" placeholder="3" {...register('target_months')} />
                </div>
                <div className="space-y-1">
                  <Label>Savings target (%)</Label>
                  <Input type="number" placeholder="20" {...register('savings_rate_target')} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>DTI threshold (%)</Label>
                  <Input type="number" placeholder="36" {...register('dti_threshold')} />
                </div>
                <div className="space-y-1">
                  <Label>Housing ratio (%)</Label>
                  <Input type="number" placeholder="30" {...register('housing_ratio_threshold')} />
                </div>
              </div>
              <Button type="submit" className="w-full" size="sm">Save settings</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {(Object.entries(RULE_META) as [RuleKey, typeof RULE_META[RuleKey]][]).map(([key, meta]) => {
          const isEnabled = enabledKeys.has(key)
          const result = evaluatedMap.get(key)

          return (
            <Card key={key} className={result ? `border ${STATUS_STYLES[result.status]}` : ''}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <span className="text-xl leading-none mt-0.5">{meta.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold">{meta.label}</p>
                        {result && (
                          <span className={`h-2 w-2 rounded-full flex-shrink-0 ${STATUS_DOT[result.status]}`} />
                        )}
                      </div>
                      {result ? (
                        <>
                          <p className="text-sm mt-0.5">{result.message}</p>
                          {result.detail && (
                            <p className="text-xs text-muted-foreground mt-0.5">{result.detail}</p>
                          )}
                          {result.actionHint && (
                            <p className="text-xs text-muted-foreground italic mt-1">{result.actionHint}</p>
                          )}
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground mt-0.5">{meta.description}</p>
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={isEnabled}
                    onCheckedChange={checked => handleToggle(key, checked)}
                    className="flex-shrink-0"
                  />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
