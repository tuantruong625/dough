-- Helper: get calling user's household_id
CREATE OR REPLACE FUNCTION current_household_id()
RETURNS UUID LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT household_id FROM profiles WHERE id = auth.uid();
$$;

-- Profiles RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users read own profile"
  ON profiles FOR SELECT USING (id = auth.uid());

CREATE POLICY "household members read partner profile"
  ON profiles FOR SELECT
  USING (household_id IS NOT NULL AND household_id = current_household_id());

CREATE POLICY "users update own profile"
  ON profiles FOR UPDATE USING (id = auth.uid());

-- Households RLS
ALTER TABLE households ENABLE ROW LEVEL SECURITY;

CREATE POLICY "household members read household"
  ON households FOR SELECT USING (id = current_household_id());

CREATE POLICY "users create household"
  ON households FOR INSERT WITH CHECK (created_by = auth.uid());

CREATE POLICY "household creator update"
  ON households FOR UPDATE USING (created_by = auth.uid());

-- Household invites RLS
ALTER TABLE household_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "creator reads invites"
  ON household_invites FOR SELECT USING (created_by = auth.uid());

CREATE POLICY "creator creates invites"
  ON household_invites FOR INSERT WITH CHECK (created_by = auth.uid());

-- Accept household invite (atomic, prevents double-accept and multi-household join)
CREATE OR REPLACE FUNCTION accept_household_invite(p_invite_code TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_invite household_invites%ROWTYPE;
  v_profile profiles%ROWTYPE;
BEGIN
  -- Check caller doesn't already have a household
  SELECT * INTO v_profile FROM profiles WHERE id = auth.uid();
  IF v_profile.household_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_in_household');
  END IF;

  -- Lock and validate invite
  SELECT * INTO v_invite
  FROM household_invites
  WHERE invite_code = p_invite_code
    AND accepted_at IS NULL
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'invalid_or_expired');
  END IF;

  -- Mark invite as accepted
  UPDATE household_invites
  SET accepted_at = now()
  WHERE id = v_invite.id AND accepted_at IS NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_accepted');
  END IF;

  -- Assign household and role to joining user
  UPDATE profiles
  SET household_id = v_invite.household_id,
      role = 'partner_2'
  WHERE id = auth.uid();

  -- Ensure inviter has partner_1 role
  UPDATE profiles
  SET role = 'partner_1'
  WHERE id = v_invite.created_by AND role IS NULL;

  RETURN jsonb_build_object('success', true, 'household_id', v_invite.household_id);
END;
$$;
