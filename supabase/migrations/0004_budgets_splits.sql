-- Budgets
CREATE TABLE budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  category_id UUID REFERENCES categories(id) ON DELETE CASCADE NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('household', 'individual')),
  user_id UUID REFERENCES profiles(id),
  monthly_amount NUMERIC(14,2) NOT NULL,
  effective_from DATE NOT NULL,
  effective_to DATE,
  alert_threshold_pct INT DEFAULT 80,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (household_id, category_id, scope, user_id, effective_from)
);

ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members manage budgets"
  ON budgets FOR ALL USING (household_id = current_household_id());

-- Splits
CREATE TABLE splits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
  payer_user_id UUID REFERENCES profiles(id) NOT NULL,
  total_amount NUMERIC(14,2) NOT NULL,
  payer_share NUMERIC(14,2) NOT NULL,
  payee_share NUMERIC(14,2) NOT NULL,
  split_type TEXT NOT NULL CHECK (split_type IN ('equal', 'percentage', 'amount')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'settled', 'cancelled')),
  settled_at TIMESTAMPTZ,
  settlement_transaction_id UUID REFERENCES transactions(id),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE splits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members manage splits"
  ON splits FOR ALL USING (household_id = current_household_id());

-- Recurring transactions (bill detection)
CREATE TABLE recurring_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id),
  merchant_name TEXT NOT NULL,
  average_amount NUMERIC(14,2),
  frequency TEXT CHECK (frequency IN ('weekly', 'biweekly', 'monthly', 'quarterly', 'annual')),
  next_expected_date DATE,
  last_seen_date DATE,
  category_id UUID REFERENCES categories(id),
  is_active BOOLEAN DEFAULT true,
  reminder_days_before INT DEFAULT 3,
  detection_confidence NUMERIC(3,2),
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE recurring_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members manage recurring"
  ON recurring_transactions FOR ALL USING (household_id = current_household_id());
