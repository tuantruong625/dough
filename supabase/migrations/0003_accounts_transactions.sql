-- Plaid items (one per bank connection)
CREATE TABLE plaid_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  owner_user_id UUID REFERENCES profiles(id),
  plaid_item_id TEXT UNIQUE NOT NULL,
  plaid_institution_id TEXT NOT NULL,
  institution_name TEXT NOT NULL,
  access_token_encrypted TEXT NOT NULL,
  cursor TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'error', 'pending_reauth')),
  last_sync_at TIMESTAMPTZ,
  error_code TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Never expose encrypted token to authenticated users
REVOKE SELECT (access_token_encrypted) ON plaid_items FROM authenticated;

ALTER TABLE plaid_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members read plaid items"
  ON plaid_items FOR SELECT USING (household_id = current_household_id());

-- Accounts
CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  plaid_item_id UUID REFERENCES plaid_items(id) ON DELETE CASCADE,
  plaid_account_id TEXT UNIQUE,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('joint', 'individual')),
  owner_user_id UUID REFERENCES profiles(id),
  account_type TEXT NOT NULL CHECK (account_type IN ('depository', 'credit', 'loan', 'investment')),
  account_subtype TEXT,
  name TEXT NOT NULL,
  mask TEXT,
  current_balance NUMERIC(14,2),
  available_balance NUMERIC(14,2),
  currency TEXT DEFAULT 'CAD',
  is_manual BOOLEAN DEFAULT false,
  is_archived BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT individual_needs_owner CHECK (owner_type = 'joint' OR owner_user_id IS NOT NULL)
);

ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members read accounts"
  ON accounts FOR SELECT USING (household_id = current_household_id());
CREATE POLICY "household members insert accounts"
  ON accounts FOR INSERT WITH CHECK (household_id = current_household_id());
CREATE POLICY "household members update accounts"
  ON accounts FOR UPDATE USING (household_id = current_household_id());

-- Categories (system-wide + per-household custom)
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES categories(id),
  icon TEXT,
  color TEXT,
  budget_group TEXT CHECK (budget_group IN ('need', 'want', 'savings')),
  is_system BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read system or own categories"
  ON categories FOR SELECT
  USING (is_system = true OR household_id = current_household_id());
CREATE POLICY "household members create categories"
  ON categories FOR INSERT WITH CHECK (household_id = current_household_id());
CREATE POLICY "household members update categories"
  ON categories FOR UPDATE USING (household_id = current_household_id());

-- Transactions
CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id UUID REFERENCES households(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES accounts(id) ON DELETE CASCADE NOT NULL,
  plaid_transaction_id TEXT UNIQUE,
  amount NUMERIC(14,2) NOT NULL,
  currency TEXT DEFAULT 'CAD',
  date DATE NOT NULL,
  authorized_date DATE,
  merchant_name TEXT,
  description TEXT,
  plaid_category TEXT[],
  category_id UUID REFERENCES categories(id),
  category_override BOOLEAN DEFAULT false,
  tag TEXT CHECK (tag IN ('joint', 'individual')),
  notes TEXT,
  is_pending BOOLEAN DEFAULT false,
  is_recurring BOOLEAN DEFAULT false,
  recurring_id UUID,
  is_hidden BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_tx_household_date ON transactions(household_id, date DESC);
CREATE INDEX idx_tx_account_date ON transactions(account_id, date DESC);
CREATE INDEX idx_tx_category ON transactions(category_id);

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members read transactions"
  ON transactions FOR SELECT USING (household_id = current_household_id());
CREATE POLICY "household members insert transactions"
  ON transactions FOR INSERT WITH CHECK (household_id = current_household_id());
CREATE POLICY "household members update transactions"
  ON transactions FOR UPDATE USING (household_id = current_household_id());

-- Updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER transactions_updated_at
  BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
