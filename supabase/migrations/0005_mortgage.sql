-- Mortgage details (extends an account of subtype=mortgage)
CREATE TABLE mortgage_details (
  account_id UUID PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  original_principal NUMERIC(14,2) NOT NULL,
  current_principal NUMERIC(14,2) NOT NULL,
  interest_rate NUMERIC(6,4) NOT NULL,
  term_months INT NOT NULL,
  amortization_months INT NOT NULL,
  payment_frequency TEXT NOT NULL CHECK (payment_frequency IN ('monthly', 'biweekly', 'weekly', 'accelerated_biweekly')),
  regular_payment NUMERIC(14,2) NOT NULL,
  start_date DATE NOT NULL,
  maturity_date DATE,
  renewal_date DATE,
  prepayment_allowance_pct NUMERIC(5,2) DEFAULT 10.0,
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE mortgage_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members manage mortgage"
  ON mortgage_details FOR ALL
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE household_id = current_household_id()
    )
  );

-- Mortgage payment schedule (amortization rows)
CREATE TABLE mortgage_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES accounts(id) ON DELETE CASCADE NOT NULL,
  payment_number INT NOT NULL,
  scheduled_date DATE NOT NULL,
  principal_portion NUMERIC(14,2) NOT NULL,
  interest_portion NUMERIC(14,2) NOT NULL,
  remaining_balance NUMERIC(14,2) NOT NULL,
  actual_transaction_id UUID REFERENCES transactions(id),
  is_extra_payment BOOLEAN DEFAULT false,
  UNIQUE (account_id, payment_number)
);

ALTER TABLE mortgage_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "household members read mortgage payments"
  ON mortgage_payments FOR SELECT
  USING (
    account_id IN (
      SELECT id FROM accounts WHERE household_id = current_household_id()
    )
  );
