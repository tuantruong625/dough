-- System category for inflows (Plaid: negative amount). budget_group NULL — not part of 50/30/20 spend buckets.
INSERT INTO categories (id, name, icon, color, budget_group, is_system)
SELECT gen_random_uuid(), 'Income', '💵', '#15803d', NULL, true
WHERE NOT EXISTS (
  SELECT 1
  FROM categories c
  WHERE c.is_system = true
    AND c.household_id IS NULL
    AND c.name = 'Income'
);
