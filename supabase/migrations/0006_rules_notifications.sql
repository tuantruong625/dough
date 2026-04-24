-- Financial rules (per household, user-selectable)
CREATE TABLE financial_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  rule_key TEXT NOT NULL CHECK (rule_key IN (
    '50_30_20', 'emergency_fund', 'housing_ratio', 'dti_ratio',
    'savings_rate', 'credit_utilization', 'mortgage_prepayment'
  )),
  is_enabled BOOLEAN DEFAULT true,
  config JSONB DEFAULT '{}'::jsonb,
  last_evaluated_at TIMESTAMPTZ,
  last_status TEXT CHECK (last_status IN ('pass', 'warn', 'fail')),
  UNIQUE (household_id, rule_key)
);

ALTER TABLE financial_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members manage rules"
  ON financial_rules FOR ALL USING (household_id = current_household_id());

-- Notifications (in-app)
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  data JSONB,
  read_at TIMESTAMPTZ,
  push_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_notifications_user ON notifications(user_id, created_at DESC);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users read own notifications"
  ON notifications FOR SELECT
  USING (user_id = auth.uid() OR (user_id IS NULL AND household_id = current_household_id()));
CREATE POLICY "users update own notifications"
  ON notifications FOR UPDATE USING (user_id = auth.uid());

-- Push subscriptions
CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own push subscriptions"
  ON push_subscriptions FOR ALL USING (user_id = auth.uid());
