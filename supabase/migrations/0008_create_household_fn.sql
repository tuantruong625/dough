CREATE OR REPLACE FUNCTION create_household(p_name TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_household_id UUID;
BEGIN
  -- Verify caller is authenticated
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'unauthenticated');
  END IF;

  -- Check caller doesn't already have a household
  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND household_id IS NOT NULL) THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_in_household');
  END IF;

  -- Create the household
  INSERT INTO households (name, created_by)
  VALUES (p_name, auth.uid())
  RETURNING id INTO v_household_id;

  -- Assign to the creating user
  UPDATE profiles
  SET household_id = v_household_id,
      role = 'partner_1'
  WHERE id = auth.uid();

  RETURN jsonb_build_object('success', true, 'household_id', v_household_id);
END;
$$;
