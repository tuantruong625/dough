-- Backfill category_id using merchant_name / description pattern matching.
-- Runs only on rows where category_id IS NULL and category_override = false.
-- Checks merchant_name first, falls back to description.

WITH pattern_map (pattern, category_name) AS (
  VALUES
    -- Airlines / Travel
    ('%airline%',          'Travel'),
    ('%united air%',       'Travel'),
    ('%air canada%',       'Travel'),
    ('%westjet%',          'Travel'),
    ('%delta%air%',        'Travel'),
    ('%airport%',          'Travel'),
    ('%hotel%',            'Travel'),
    ('%marriott%',         'Travel'),
    ('%hilton%',           'Travel'),
    ('%airbnb%',           'Travel'),
    ('%vrbo%',             'Travel'),

    -- Ride share / Transportation
    ('%uber%',             'Transportation'),
    ('%lyft%',             'Transportation'),
    ('%taxi%',             'Transportation'),
    ('%transit%',          'Transportation'),
    ('%subway%',           'Transportation'),
    ('%bus pass%',         'Transportation'),
    ('%parking%',          'Transportation'),
    ('%gas station%',      'Transportation'),
    ('%petro%',            'Transportation'),
    ('%shell%',            'Transportation'),
    ('%esso%',             'Transportation'),

    -- Coffee
    ('%starbucks%',        'Coffee'),
    ('%tim horton%',       'Coffee'),
    ('%second cup%',       'Coffee'),
    ('%coffee%',           'Coffee'),

    -- Dining Out
    ('%mcdonald%',         'Dining Out'),
    ('%kfc%',              'Dining Out'),
    ('%burger king%',      'Dining Out'),
    ('%wendy%',            'Dining Out'),
    ('%subway%sandwi%',    'Dining Out'),
    ('%pizza%',            'Dining Out'),
    ('%restaurant%',       'Dining Out'),
    ('%doordash%',         'Dining Out'),
    ('%skip the dishes%',  'Dining Out'),
    ('%uber eats%',        'Dining Out'),
    ('%instacart%rest%',   'Dining Out'),

    -- Groceries
    ('%loblaws%',          'Groceries'),
    ('%metro%grocer%',     'Groceries'),
    ('%superstore%',       'Groceries'),
    ('%sobeys%',           'Groceries'),
    ('%whole foods%',      'Groceries'),
    ('%trader joe%',       'Groceries'),
    ('%instacart%',        'Groceries'),
    ('%grocery%',          'Groceries'),
    ('%supermarket%',      'Groceries'),

    -- Fitness
    ('%climbing%',         'Fitness'),
    ('%gym%',              'Fitness'),
    ('%equinox%',          'Fitness'),
    ('%goodlife%',         'Fitness'),
    ('%planet fitness%',   'Fitness'),
    ('%peloton%',          'Fitness'),
    ('%crossfit%',         'Fitness'),
    ('%yoga%',             'Fitness'),
    ('%bicycle shop%',     'Fitness'),
    ('%bike shop%',        'Fitness'),

    -- Shopping
    ('%amazon%',           'Shopping'),
    ('%walmart%',          'Shopping'),
    ('%costco%',           'Shopping'),
    ('%target%',           'Shopping'),
    ('%best buy%',         'Shopping'),
    ('%apple store%',      'Shopping'),
    ('%shopify%',          'Shopping'),
    ('%sparkfun%',         'Shopping'),

    -- Entertainment
    ('%netflix%',          'Subscriptions'),
    ('%spotify%',          'Subscriptions'),
    ('%disney%',           'Subscriptions'),
    ('%hulu%',             'Subscriptions'),
    ('%apple music%',      'Subscriptions'),
    ('%amazon prime%',     'Subscriptions'),
    ('%subscription%',     'Subscriptions'),
    ('%cinema%',           'Entertainment'),
    ('%movie%',            'Entertainment'),
    ('%theatre%',          'Entertainment'),

    -- Utilities
    ('%hydro%',            'Utilities'),
    ('%enbridge%',         'Utilities'),
    ('%utility%',          'Utilities'),
    ('%electric%',         'Utilities'),
    ('%water bill%',       'Utilities'),
    ('%rogers%',           'Phone'),
    ('%bell canada%',      'Phone'),
    ('%telus%',            'Phone'),
    ('%fido%',             'Phone'),
    ('%internet%',         'Internet'),

    -- Transfers / Payments
    ('%credit card%payment%', 'Transfers'),
    ('%automatic payment%',   'Transfers'),
    ('%e-transfer%',          'Transfers'),
    ('%interac%',             'Transfers'),
    ('%cd deposit%',          'Transfers'),
    ('%intrst pymnt%',        'Transfers'),
    ('%gusto pay%',           'Transfers'),
    ('%payroll%',             'Transfers'),
    ('%ach%credit%',          'Transfers'),

    -- Personal care
    ('%salon%',            'Personal Care'),
    ('%spa%',              'Personal Care'),
    ('%beauty%',           'Personal Care'),
    ('%barber%',           'Personal Care'),

    -- Healthcare
    ('%pharmacy%',         'Healthcare'),
    ('%shoppers drug%',    'Healthcare'),
    ('%rexall%',           'Healthcare'),
    ('%london drugs%',     'Healthcare'),
    ('%medical%',          'Healthcare'),
    ('%dental%',           'Healthcare'),
    ('%clinic%',           'Healthcare'),
    ('%hospital%',         'Healthcare')
),
resolved AS (
  SELECT
    t.id,
    (
      SELECT c.id
      FROM categories c
      JOIN pattern_map pm ON pm.category_name = c.name
      WHERE
        LOWER(COALESCE(t.merchant_name, t.description, '')) LIKE LOWER(pm.pattern)
      ORDER BY length(pm.pattern) DESC  -- prefer more specific patterns
      LIMIT 1
    ) AS resolved_category_id
  FROM transactions t
  WHERE t.category_id IS NULL
    AND t.category_override = false
)
UPDATE transactions t
SET category_id = r.resolved_category_id
FROM resolved r
WHERE t.id = r.id
  AND r.resolved_category_id IS NOT NULL;
