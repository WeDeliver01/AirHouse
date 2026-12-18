-- Migration 043: admin-controlled fees, the creator-signup switch, and
-- connected social accounts.

\set ON_ERROR_STOP on

CREATE OR REPLACE FUNCTION ssf_check(p_label TEXT, p_ok BOOLEAN) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok THEN
    RAISE NOTICE 'PASS  %', p_label;
  ELSE
    RAISE EXCEPTION 'FAIL  %', p_label;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION try_sql(p_user UUID, p_sql TEXT) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE r TEXT;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  EXECUTE p_sql INTO r;
  RETURN 'OK:' || COALESCE(r,'');
EXCEPTION WHEN OTHERS THEN RETURN 'ERR:' || SQLERRM;
END $$;

\ir ../migrations/043_creator_signup_social_and_fees.sql

\echo '--- PLATFORM SETTINGS: VALIDATION (043) ---'

DO $$
DECLARE
  admin   UUID := '44444444-4444-4444-8444-444444444444';
  creator UUID := '22222222-2222-4222-8222-222222222222';
  res TEXT;
BEGIN
  res := try_sql(creator, $q$SELECT set_platform_setting('payout_fee_rate', '0.01'::jsonb)::text$q$);
  PERFORM ssf_check('A creator cannot change fees', res LIKE 'ERR:Only super admins%');

  res := try_sql(admin, $q$SELECT set_platform_setting('platform_fee_rate', '3'::jsonb)::text$q$);
  PERFORM ssf_check('A 300% platform share is refused', res LIKE 'ERR:The platform share must be between%');

  res := try_sql(admin, $q$SELECT set_platform_setting('payout_fee_rate', '"5%"'::jsonb)::text$q$);
  PERFORM ssf_check('A fee given as text is refused', res LIKE 'ERR:payout_fee_rate must be a number%');

  res := try_sql(admin, $q$SELECT set_platform_setting('payout_fee_flat', '-1'::jsonb)::text$q$);
  PERFORM ssf_check('A negative flat payout fee is refused', res LIKE 'ERR:The flat payout fee must be between%');

  res := try_sql(admin, $q$SELECT set_platform_setting('min_payout_amount', '0'::jsonb)::text$q$);
  PERFORM ssf_check('A zero minimum payout is refused', res LIKE 'ERR:The minimum payout must be between%');

  res := try_sql(admin, $q$SELECT set_platform_setting('allow_creator_signups', '"yes"'::jsonb)::text$q$);
  PERFORM ssf_check('The signup switch only takes true or false', res LIKE 'ERR:allow_creator_signups must be true or false%');

  res := try_sql(admin, $q$SELECT set_platform_setting('allow_creator_signups', 'false'::jsonb)::text$q$);
  PERFORM ssf_check('An admin can switch creator signups off', res = 'OK:false');

  PERFORM ssf_check('The switch is audited',
    EXISTS (SELECT 1 FROM audit_logs WHERE action = 'platform_setting_changed'
            AND metadata->>'key' = 'allow_creator_signups'));

  res := try_sql(admin, $q$SELECT set_platform_setting('payments_mode', '"bitcoin"'::jsonb)::text$q$);
  PERFORM ssf_check('payments_mode is still guarded', res LIKE 'ERR:payments_mode must be%');
END $$;

\echo '--- PUBLIC SIGNUP SETTINGS (043) ---'

SET ROLE anon;
DO $$
DECLARE j JSONB;
BEGIN
  j := get_public_signup_settings();
  PERFORM ssf_check('Anyone can read whether creator signup is open', (j->>'allow_creator_signups') = 'false');
  PERFORM ssf_check('The public settings carry the fee terms', j ? 'platform_fee_rate' AND j ? 'payout_fee_rate');
END $$;
RESET ROLE;

DO $$
DECLARE blocked BOOLEAN := false;
BEGIN
  SET LOCAL ROLE anon;
  BEGIN
    PERFORM 1 FROM platform_settings;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  RESET ROLE;
  PERFORM ssf_check('Anon still cannot read the settings table itself', blocked);
END $$;

\echo '--- PAYOUT FEES FROM SETTINGS (043) ---'

DO $$
DECLARE
  admin   UUID := '44444444-4444-4444-8444-444444444444';
  creator UUID := '22222222-2222-4222-8222-222222222222';
  res TEXT; fee DECIMAL; net DECIMAL;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  PERFORM set_platform_setting('payout_fee_rate', '0.05'::jsonb);
  PERFORM set_platform_setting('payout_fee_flat', '10'::jsonb);
  PERFORM set_platform_setting('min_payout_amount', '150'::jsonb);

  UPDATE wallets SET balance = balance + 1000
  WHERE user_id = creator AND wallet_type = 'creator';

  res := try_sql(creator,
    $q$SELECT request_creator_payout(120, 'bbbbbbbb-0000-4000-8000-000000000001', 'ssf-payout-0001')::text$q$);
  PERFORM ssf_check('The minimum payout comes from settings (R150)', res LIKE 'ERR:Minimum payout amount is R150.00%');

  res := try_sql(creator,
    $q$SELECT request_creator_payout(200, 'bbbbbbbb-0000-4000-8000-000000000001', 'ssf-payout-0002')::text$q$);
  PERFORM ssf_check('A payout above the configured minimum succeeds', res LIKE 'OK:%"success": true%');

  SELECT payout_fee, net_amount INTO fee, net FROM payout_requests
  WHERE id = (SELECT (result->>'payout_id')::uuid FROM financial_operations WHERE idempotency_key = 'ssf-payout-0002');
  PERFORM ssf_check('Payout fee is 5% plus R10 flat (R20)', fee = 20.00);
  PERFORM ssf_check('Creator receives R180', net = 180.00);

  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  PERFORM set_platform_setting('payout_fee_flat', '500'::jsonb);
  res := try_sql(creator,
    $q$SELECT request_creator_payout(200, 'bbbbbbbb-0000-4000-8000-000000000001', 'ssf-payout-0003')::text$q$);
  PERFORM ssf_check('A fee that would swallow the payout is refused', res LIKE 'ERR:The payout fee%');

  -- Restore what the rest of the platform expects.
  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  PERFORM set_platform_setting('payout_fee_rate', '0.03'::jsonb);
  PERFORM set_platform_setting('payout_fee_flat', '0'::jsonb);
  PERFORM set_platform_setting('min_payout_amount', '100'::jsonb);
  PERFORM set_platform_setting('allow_creator_signups', 'true'::jsonb);
END $$;

\echo '--- PER-CAMPAIGN SPLIT OVERRIDE (043) ---'

INSERT INTO creator_rate_cards (id, creator_id, platform, deliverable_type, label, unit_price_cents)
VALUES ('eeeeeeee-0000-4000-8000-000000000043','33333333-3333-4333-8333-333333333333','youtube','video','YouTube Video',100000)
ON CONFLICT DO NOTHING;

INSERT INTO campaign_carts (id, developer_id, creator_id, status)
VALUES ('dddddddd-0000-4000-8000-000000000043','55555555-5555-4555-8555-555555555555',
        '33333333-3333-4333-8333-333333333333','draft')
ON CONFLICT DO NOTHING;

INSERT INTO campaign_cart_items (cart_id, rate_card_id, platform, deliverable_type, label, quantity, unit_price_cents)
VALUES ('dddddddd-0000-4000-8000-000000000043','eeeeeeee-0000-4000-8000-000000000043','youtube','video','YouTube Video',1,100000);

DO $$
DECLARE
  admin UUID := '44444444-4444-4444-8444-444444444444';
  dev   UUID := '55555555-5555-4555-8555-555555555555';
  j JSONB; res TEXT; v_campaign UUID; v_intent UUID; bal DECIMAL;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', dev::text, true);
  j := checkout_campaign_cart('dddddddd-0000-4000-8000-000000000043','Split Test','Prop','Loc','ssf-checkout-0001');
  v_campaign := (j->>'campaign_id')::UUID;
  v_intent   := (j->'payment_intent'->>'payment_intent_id')::UUID;

  res := try_sql(dev, format($q$SELECT set_campaign_fee_rate('%s', 0.10)::text$q$, v_campaign));
  PERFORM ssf_check('A developer cannot change a campaign split', res LIKE 'ERR:Only super admins%');

  res := try_sql(admin, format($q$SELECT set_campaign_fee_rate('%s', 0.95)::text$q$, v_campaign));
  PERFORM ssf_check('A split above 90% is refused', res LIKE 'ERR:The platform share must be between%');

  res := try_sql(admin, format($q$SELECT set_campaign_fee_rate('%s', 0.10)::text$q$, v_campaign));
  PERFORM ssf_check('An admin can set a 10% split on an unpaid campaign', res LIKE 'OK:%"success": true%');
  PERFORM ssf_check('The campaign shows the new creator budget (R900)',
    (SELECT creator_budget FROM campaigns WHERE id = v_campaign) = 900.00);

  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  j := confirm_manual_payment(v_intent, 'SSF-REF', 'ssf-confirm-0001');
  PERFORM ssf_check('Confirmation uses the campaign override (R100 fee)', (j->>'platform_fee_cents')::BIGINT = 10000);

  SELECT balance INTO bal FROM wallets
  WHERE user_id = '33333333-3333-4333-8333-333333333333' AND wallet_type = 'creator';
  PERFORM ssf_check('The creator is credited R900', bal = 900.00);
  PERFORM ssf_check('The ledger still balances', ledger_is_balanced());

  res := try_sql(admin, format($q$SELECT set_campaign_fee_rate('%s', 0.20)::text$q$, v_campaign));
  PERFORM ssf_check('A paid campaign''s split cannot change', res LIKE 'ERR:This campaign has already been paid%');
END $$;

\echo '--- CONNECTED SOCIAL ACCOUNTS (043) ---'

INSERT INTO creator_social_accounts (id, creator_id, platform, provider_account_id, username, followers_count, status)
VALUES
  ('5c000000-0000-4000-8000-000000000001','22222222-2222-4222-8222-222222222222','instagram','ig-1001','creator.one',12000,'active'),
  ('5c000000-0000-4000-8000-000000000002','22222222-2222-4222-8222-222222222222','tiktok','tt-2002','creatorone',5000,'needs_reauth');

INSERT INTO creator_social_tokens (account_id, access_token_enc)
VALUES ('5c000000-0000-4000-8000-000000000001','v1.sealed.ciphertext');

DO $$
DECLARE ok BOOLEAN := false;
BEGIN
  BEGIN
    INSERT INTO creator_social_accounts (creator_id, platform, provider_account_id)
    VALUES ('33333333-3333-4333-8333-333333333333','instagram','ig-1001');
  EXCEPTION WHEN unique_violation THEN ok := true;
  END;
  PERFORM ssf_check('One platform account cannot be linked to two creators', ok);
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
BEGIN
  PERFORM ssf_check('A creator sees their own linked accounts',
    (SELECT count(*) FROM creator_social_accounts) = 2);
END $$;

DO $$
DECLARE blocked BOOLEAN := false;
BEGIN
  BEGIN
    PERFORM 1 FROM creator_social_tokens;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  PERFORM ssf_check('Not even the owner can read the tokens table', blocked);
END $$;

DO $$
DECLARE blocked BOOLEAN := false;
BEGIN
  BEGIN
    UPDATE creator_social_accounts SET followers_count = 9999999;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  PERFORM ssf_check('A creator cannot edit their verified numbers', blocked);
END $$;

SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
BEGIN
  PERFORM ssf_check('A developer cannot read another user''s account rows',
    (SELECT count(*) FROM creator_social_accounts) = 0);
  PERFORM ssf_check('A developer sees only active accounts through the verified-stats view',
    (SELECT count(*) FROM creator_verified_stats WHERE creator_id = '22222222-2222-4222-8222-222222222222') = 1);
  PERFORM ssf_check('The view carries the verified follower count',
    (SELECT followers_count FROM creator_verified_stats WHERE platform = 'instagram') = 12000);
END $$;

SELECT set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', false);
DO $$
BEGIN
  PERFORM ssf_check('A super admin sees every linked account',
    (SELECT count(*) FROM creator_social_accounts) >= 2);
END $$;
RESET ROLE;

SET ROLE anon;
DO $$
DECLARE blocked BOOLEAN := false;
BEGIN
  BEGIN
    PERFORM 1 FROM creator_verified_stats;
  EXCEPTION WHEN insufficient_privilege THEN blocked := true;
  END;
  PERFORM ssf_check('Signed-out visitors cannot read verified stats', blocked);
END $$;
RESET ROLE;

\ir ../migrations/043_creator_signup_social_and_fees.sql

DO $$
BEGIN
  PERFORM ssf_check('043 is safe to re-run',
    (SELECT count(*) FROM creator_social_accounts) = 2
    AND (SELECT value FROM platform_settings WHERE key = 'payout_fee_rate') = '0.03'::jsonb);
END $$;
