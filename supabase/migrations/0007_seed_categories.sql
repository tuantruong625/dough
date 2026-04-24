-- System categories with 50/30/20 budget group mapping
INSERT INTO categories (id, name, icon, color, budget_group, is_system) VALUES
  -- Needs
  (gen_random_uuid(), 'Housing', '🏠', '#6366f1', 'need', true),
  (gen_random_uuid(), 'Groceries', '🛒', '#22c55e', 'need', true),
  (gen_random_uuid(), 'Utilities', '⚡', '#f59e0b', 'need', true),
  (gen_random_uuid(), 'Transportation', '🚗', '#3b82f6', 'need', true),
  (gen_random_uuid(), 'Insurance', '🛡️', '#8b5cf6', 'need', true),
  (gen_random_uuid(), 'Healthcare', '🏥', '#ef4444', 'need', true),
  (gen_random_uuid(), 'Childcare', '👶', '#ec4899', 'need', true),
  (gen_random_uuid(), 'Phone', '📱', '#14b8a6', 'need', true),
  (gen_random_uuid(), 'Internet', '🌐', '#06b6d4', 'need', true),

  -- Wants
  (gen_random_uuid(), 'Dining Out', '🍽️', '#f97316', 'want', true),
  (gen_random_uuid(), 'Coffee', '☕', '#92400e', 'want', true),
  (gen_random_uuid(), 'Entertainment', '🎬', '#7c3aed', 'want', true),
  (gen_random_uuid(), 'Subscriptions', '📺', '#2563eb', 'want', true),
  (gen_random_uuid(), 'Shopping', '🛍️', '#db2777', 'want', true),
  (gen_random_uuid(), 'Travel', '✈️', '#0891b2', 'want', true),
  (gen_random_uuid(), 'Fitness', '💪', '#16a34a', 'want', true),
  (gen_random_uuid(), 'Personal Care', '💅', '#d97706', 'want', true),
  (gen_random_uuid(), 'Gifts', '🎁', '#dc2626', 'want', true),
  (gen_random_uuid(), 'Hobbies', '🎨', '#7c3aed', 'want', true),
  (gen_random_uuid(), 'Alcohol & Bars', '🍺', '#b45309', 'want', true),

  -- Savings
  (gen_random_uuid(), 'Emergency Fund', '🆘', '#059669', 'savings', true),
  (gen_random_uuid(), 'RRSP', '📈', '#0d9488', 'savings', true),
  (gen_random_uuid(), 'TFSA', '💰', '#0284c7', 'savings', true),
  (gen_random_uuid(), 'Mortgage Principal', '🏡', '#4f46e5', 'savings', true),
  (gen_random_uuid(), 'Investments', '📊', '#7c3aed', 'savings', true),
  (gen_random_uuid(), 'Vacation Fund', '🌴', '#0891b2', 'savings', true),

  -- Uncategorized
  (gen_random_uuid(), 'Transfers', '↔️', '#94a3b8', null, true),
  (gen_random_uuid(), 'Other', '📦', '#64748b', null, true);
