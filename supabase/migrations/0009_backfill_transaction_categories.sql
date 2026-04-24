-- Backfill category_id for transactions that have plaid_category data but no category assigned.
-- Respects category_override = true (manual edits are never overwritten).
-- Checks subcategory (index 2) before primary (index 1) for specificity.

WITH category_map (plaid_name, category_name) AS (
  VALUES
    ('Restaurants',                          'Dining Out'),
    ('Fast Food',                            'Dining Out'),
    ('Food and Drink',                       'Dining Out'),
    ('Coffee Shop',                          'Coffee'),
    ('Bar',                                  'Alcohol & Bars'),
    ('Nightlife',                            'Alcohol & Bars'),
    ('Groceries',                            'Groceries'),
    ('Supermarkets and Groceries',           'Groceries'),
    ('Taxi',                                 'Transportation'),
    ('Ride Share',                           'Transportation'),
    ('Gas Stations',                         'Transportation'),
    ('Parking',                              'Transportation'),
    ('Public Transportation Services',       'Transportation'),
    ('Transportation',                       'Transportation'),
    ('Airlines and Aviation Services',       'Travel'),
    ('Hotels and Motels',                    'Travel'),
    ('Lodging',                              'Travel'),
    ('Car Rental',                           'Travel'),
    ('Travel',                               'Travel'),
    ('Pharmacies',                           'Healthcare'),
    ('Doctors',                              'Healthcare'),
    ('Dentists',                             'Healthcare'),
    ('Hospitals, Clinics and Medical Centers','Healthcare'),
    ('Healthcare',                           'Healthcare'),
    ('Gyms and Fitness Centers',             'Fitness'),
    ('Sports',                               'Fitness'),
    ('Department Stores',                    'Shopping'),
    ('Clothing and Accessories',             'Shopping'),
    ('Electronics',                          'Shopping'),
    ('Online Marketplaces',                  'Shopping'),
    ('Shops',                                'Shopping'),
    ('Arts and Entertainment',               'Entertainment'),
    ('Movies',                               'Entertainment'),
    ('Music',                                'Entertainment'),
    ('Games',                                'Entertainment'),
    ('Amusement',                            'Entertainment'),
    ('Utilities',                            'Utilities'),
    ('Internet Services',                    'Internet'),
    ('Telephone Services',                   'Phone'),
    ('Cable',                                'Subscriptions'),
    ('Streaming Services',                   'Subscriptions'),
    ('Software',                             'Subscriptions'),
    ('Insurance',                            'Insurance'),
    ('Mortgages and Rent',                   'Housing'),
    ('Rent',                                 'Housing'),
    ('Home',                                 'Housing'),
    ('Transfer',                             'Transfers'),
    ('Credit Card',                          'Transfers'),
    ('Payment',                              'Transfers'),
    ('Personal Care',                        'Personal Care'),
    ('Hair and Beauty',                      'Personal Care'),
    ('Gifts',                                'Gifts')
),
resolved AS (
  SELECT
    t.id,
    COALESCE(
      -- subcategory (Plaid array index 2 — more specific)
      (SELECT c.id FROM categories c
         JOIN category_map cm ON cm.category_name = c.name
        WHERE cm.plaid_name = t.plaid_category[2] LIMIT 1),
      -- primary category (Plaid array index 1 — fallback)
      (SELECT c.id FROM categories c
         JOIN category_map cm ON cm.category_name = c.name
        WHERE cm.plaid_name = t.plaid_category[1] LIMIT 1)
    ) AS resolved_category_id
  FROM transactions t
  WHERE t.category_id IS NULL
    AND t.category_override = false
    AND t.plaid_category IS NOT NULL
    AND array_length(t.plaid_category, 1) > 0
)
UPDATE transactions t
SET category_id = r.resolved_category_id
FROM resolved r
WHERE t.id = r.id
  AND r.resolved_category_id IS NOT NULL;
