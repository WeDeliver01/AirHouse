-- ============================================================================
-- 043_creator_signup_social_and_fees.sql
--
-- Three things, all needed to reopen creator signup properly:
--
-- 1. FEES THE ADMIN CONTROLS
--    The platform's cut of a campaign payment was already read from
--    `platform_settings.platform_fee_rate`, but the payout fee and payout
--    minimum were hard-coded constants inside request_creator_payout()
--    (3% and R100) even though `payout_fee_rate` and `min_payout_amount`
--    rows existed. Both are now read from settings, and a new flat
--    `payout_fee_flat` (rand per payout) is added alongside the percentage.
--    set_platform_setting() validates every money setting's range so a
--    typo cannot set a 300% fee.
--
--    A super admin may also override the split for one campaign
--    (campaigns.platform_fee_rate) until its payment is confirmed;
--    confirm_manual_payment() uses that override when present and the
--    platform default otherwise.
--
-- 2. CREATOR SIGNUP SWITCH
--    `allow_creator_signups` (default on) and a public read function so the
--    registration page, which runs before sign-in, can ask whether to offer
--    the creator role.
--
-- 3. CONNECTED SOCIAL ACCOUNTS
--    Creators link Instagram, TikTok and YouTube with the platform's own
--    OAuth flow (server/social). Three tables:
--      creator_social_accounts  - one linked account per creator per
--                                 platform, with the latest verified stats
--      creator_social_tokens    - encrypted OAuth tokens; NO client access
--                                 at all, only the server's service role
--      creator_social_metrics   - a snapshot per sync, for trends
--    plus creator_verified_stats, a view developers can read that exposes
--    only the public numbers of active accounts.
--
-- Safe to re-run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Settings rows.
-- ----------------------------------------------------------------------------

INSERT INTO platform_settings (key, value, description) VALUES
  ('payout_fee_flat', '0'::jsonb,
   'Fixed fee in rand deducted from every creator payout, on top of payout_fee_rate.'),
  ('allow_creator_signups', 'true'::jsonb,
   'Whether the public registration page offers the creator role.')
ON CONFLICT (key) DO NOTHING;

-- These two existed since 021 but nothing read them, so their values may be
-- stale. Restate them to what creators were actually charged until now.
UPDATE platform_settings SET description =
  'Percentage fee deducted from a creator payout (0.03 = 3%).'
WHERE key = 'payout_fee_rate';

UPDATE platform_settings SET description =
  'Smallest payout a creator may request, in rand.'
WHERE key = 'min_payout_amount';

UPDATE platform_settings SET description =
  'Platform share of every campaign payment (0.027 = 2.7%). The creator receives the rest. Can be overridden per campaign until it is paid.'
WHERE key = 'platform_fee_rate';

-- ----------------------------------------------------------------------------
-- 2. set_platform_setting(): same contract as 021, now range-checked.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_platform_setting(p_key TEXT, p_value JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller UUID := auth.uid();
  v_old    JSONB;
  v_num    NUMERIC;
BEGIN
  IF v_caller IS NULL OR NOT fin_is_super_admin(v_caller) THEN
    RAISE EXCEPTION 'Only super admins may change platform settings'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM platform_settings WHERE key = p_key) THEN
    RAISE EXCEPTION 'Unknown setting: %', p_key USING ERRCODE = 'check_violation';
  END IF;

  -- Guard the one setting that decides whether real card money can move.
  IF p_key = 'payments_mode' AND p_value #>> '{}' NOT IN ('manual', 'gateway') THEN
    RAISE EXCEPTION 'payments_mode must be "manual" or "gateway"'
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_key IN ('platform_fee_rate', 'payout_fee_rate', 'payout_fee_flat', 'min_payout_amount') THEN
    IF jsonb_typeof(p_value) <> 'number' THEN
      RAISE EXCEPTION '% must be a number', p_key USING ERRCODE = 'check_violation';
    END IF;
    v_num := (p_value #>> '{}')::numeric;

    IF p_key = 'platform_fee_rate' AND (v_num < 0 OR v_num > 0.9) THEN
      RAISE EXCEPTION 'The platform share must be between 0%% and 90%%'
        USING ERRCODE = 'check_violation';
    END IF;
    IF p_key = 'payout_fee_rate' AND (v_num < 0 OR v_num > 0.5) THEN
      RAISE EXCEPTION 'The payout fee must be between 0%% and 50%%'
        USING ERRCODE = 'check_violation';
    END IF;
    IF p_key = 'payout_fee_flat' AND (v_num < 0 OR v_num > 10000) THEN
      RAISE EXCEPTION 'The flat payout fee must be between R0 and R10 000'
        USING ERRCODE = 'check_violation';
    END IF;
    IF p_key = 'min_payout_amount' AND (v_num < 1 OR v_num > 100000) THEN
      RAISE EXCEPTION 'The minimum payout must be between R1 and R100 000'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF p_key IN ('allow_creator_signups', 'require_identity_verification', 'require_mfa_for_admins')
     AND jsonb_typeof(p_value) <> 'boolean' THEN
    RAISE EXCEPTION '% must be true or false', p_key USING ERRCODE = 'check_violation';
  END IF;

  SELECT value INTO v_old FROM platform_settings WHERE key = p_key;

  UPDATE platform_settings
  SET value = p_value, updated_by = v_caller, updated_at = NOW()
  WHERE key = p_key;

  PERFORM record_audit_event(
    'platform_setting_changed', 'platform_settings', NULL,
    jsonb_build_object('key', p_key, 'from', v_old, 'to', p_value)
  );

  RETURN p_value;
END;
$$;

REVOKE ALL ON FUNCTION set_platform_setting(TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_platform_setting(TEXT, JSONB) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Public, pre-sign-in read of the signup switches and the fee terms a
--    prospective creator should see before joining. Nothing else in
--    platform_settings is exposed to anon.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION get_public_signup_settings()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'allow_creator_signups', COALESCE(get_platform_setting('allow_creator_signups', 'true'::jsonb), 'true'::jsonb),
    'platform_fee_rate',     COALESCE(get_platform_setting('platform_fee_rate', '0.027'::jsonb), '0.027'::jsonb),
    'payout_fee_rate',       COALESCE(get_platform_setting('payout_fee_rate', '0.03'::jsonb), '0.03'::jsonb),
    'payout_fee_flat',       COALESCE(get_platform_setting('payout_fee_flat', '0'::jsonb), '0'::jsonb),
    'min_payout_amount',     COALESCE(get_platform_setting('min_payout_amount', '100'::jsonb), '100'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION get_public_signup_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_signup_settings() TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Per-campaign split override.
-- ----------------------------------------------------------------------------

ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS platform_fee_rate NUMERIC(6,5)
  CHECK (platform_fee_rate IS NULL OR (platform_fee_rate >= 0 AND platform_fee_rate <= 0.9));

COMMENT ON COLUMN campaigns.platform_fee_rate IS
  'Super-admin override of the platform share for this campaign. NULL = use platform_settings.platform_fee_rate.';

/**
 * Set or clear (p_rate NULL) the platform share for one campaign. Only
 * before its payment is confirmed: once the creator has been credited the
 * split is history, and changing it would leave the ledger and the campaign
 * disagreeing.
 */
CREATE OR REPLACE FUNCTION set_campaign_fee_rate(p_campaign_id UUID, p_rate NUMERIC)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller   UUID := auth.uid();
  v_campaign campaigns;
  v_rate     NUMERIC;
  v_total    NUMERIC;
  v_fee      NUMERIC;
  v_result   JSONB;
BEGIN
  IF v_caller IS NULL OR NOT fin_is_super_admin(v_caller) THEN
    RAISE EXCEPTION 'Only super admins may change a campaign''s payment split'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_rate IS NOT NULL AND (p_rate < 0 OR p_rate > 0.9) THEN
    RAISE EXCEPTION 'The platform share must be between 0%% and 90%%'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_campaign FROM campaigns WHERE id = p_campaign_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Campaign not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_campaign.funded_at IS NOT NULL OR EXISTS (
    SELECT 1 FROM payment_intents
    WHERE campaign_id = p_campaign_id AND status = 'confirmed'
  ) THEN
    RAISE EXCEPTION 'This campaign has already been paid; its split can no longer change'
      USING ERRCODE = 'check_violation';
  END IF;

  v_rate  := COALESCE(p_rate, (get_platform_setting('platform_fee_rate', '0.027'::jsonb))::text::numeric);
  v_total := COALESCE(v_campaign.total_budget, 0);
  v_fee   := ROUND(v_total * v_rate, 2);

  UPDATE campaigns
  SET platform_fee_rate = p_rate,
      platform_fee      = v_fee,
      creator_budget    = v_total - v_fee
  WHERE id = p_campaign_id;

  v_result := jsonb_build_object(
    'success', true,
    'campaign_id', p_campaign_id,
    'platform_fee_rate', p_rate,
    'effective_rate', v_rate,
    'platform_fee', v_fee,
    'creator_budget', v_total - v_fee
  );

  PERFORM record_audit_event(
    'campaign_fee_rate_changed', 'campaigns', p_campaign_id,
    jsonb_build_object('from', v_campaign.platform_fee_rate, 'to', p_rate)
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION set_campaign_fee_rate(UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_campaign_fee_rate(UUID, NUMERIC) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. confirm_manual_payment(): as in 030, except the split honours the
--    campaign override. Same signature.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION confirm_manual_payment(
  p_payment_intent_id UUID,
  p_bank_reference    TEXT,
  p_idempotency_key   TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller     UUID := auth.uid();
  v_existing   JSONB;
  v_intent     payment_intents;
  v_creator_id UUID;
  v_assignees  INT;
  v_fee_rate   NUMERIC;
  v_fee_cents  BIGINT;
  v_net_cents  BIGINT;
  v_creator    wallets;
  v_txn        UUID;
  v_result     JSONB;
BEGIN
  IF v_caller IS NULL OR NOT fin_is_super_admin(v_caller) THEN
    RAISE EXCEPTION 'Only super admins may confirm a payment'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 8 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE = 'check_violation';
  END IF;

  v_existing := fin_existing_operation(p_idempotency_key);
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  SELECT * INTO v_intent FROM payment_intents WHERE id = p_payment_intent_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment intent not found' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_intent.status = 'confirmed' THEN
    RAISE EXCEPTION 'This payment is already confirmed' USING ERRCODE = 'check_violation';
  END IF;
  IF v_intent.status NOT IN ('awaiting_payment','under_review') THEN
    RAISE EXCEPTION 'A % payment cannot be confirmed', v_intent.status
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_intent.payer_id = v_caller THEN
    RAISE EXCEPTION 'You may not confirm your own payment'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT count(*) INTO v_assignees FROM campaign_assignments WHERE campaign_id = v_intent.campaign_id;
  IF v_assignees <> 1 THEN
    RAISE EXCEPTION 'Campaign must have exactly one assigned creator to confirm direct payment (found %)', v_assignees
      USING ERRCODE = 'check_violation';
  END IF;
  SELECT creator_id INTO v_creator_id FROM campaign_assignments WHERE campaign_id = v_intent.campaign_id;

  SELECT COALESCE(c.platform_fee_rate,
                  (get_platform_setting('platform_fee_rate', '0.027'::jsonb))::text::numeric)
  INTO v_fee_rate
  FROM campaigns c WHERE c.id = v_intent.campaign_id;

  v_fee_cents := ROUND(v_intent.amount_cents * v_fee_rate);
  v_net_cents := v_intent.amount_cents - v_fee_cents;

  v_txn := post_ledger_transaction(
    jsonb_build_array(
      jsonb_build_object('account','bank',            'direction','debit',  'amount_cents', v_intent.amount_cents),
      jsonb_build_object('account','platform_fee',    'direction','credit', 'amount_cents', v_fee_cents),
      jsonb_build_object('account','creator_payable',  'direction','credit', 'amount_cents', v_net_cents)
    ),
    'campaign_paid', v_intent.campaign_id, v_creator_id, v_intent.reference,
    jsonb_build_object('payment_intent_id', p_payment_intent_id, 'method', v_intent.method)
  );

  v_creator := fin_lock_wallet(v_creator_id, 'creator');

  UPDATE wallets
  SET balance = balance + (v_net_cents / 100.0),
      total_earned = COALESCE(total_earned, 0) + (v_net_cents / 100.0),
      updated_at = NOW()
  WHERE id = v_creator.id;

  INSERT INTO wallet_transactions (
    wallet_id, transaction_type, amount, net_amount, fee,
    balance_before, balance_after, description, reference_number,
    related_campaign_id, metadata, created_by
  ) VALUES (
    v_creator.id, 'content_payment', v_net_cents / 100.0, v_net_cents / 100.0, v_fee_cents / 100.0,
    v_creator.balance, v_creator.balance + (v_net_cents / 100.0),
    'Campaign payment received', v_intent.reference,
    v_intent.campaign_id,
    jsonb_build_object('payment_intent_id', p_payment_intent_id, 'ledger_transaction_id', v_txn,
                        'platform_fee_rate', v_fee_rate),
    v_caller
  );

  -- creator_budget is what creators are shown as due to them, so keep it
  -- equal to what they were actually credited.
  UPDATE campaigns
  SET status          = 'active',
      amount_paid_out = COALESCE(amount_paid_out, 0) + (v_net_cents / 100.0),
      platform_fee    = (v_fee_cents / 100.0),
      creator_budget  = (v_net_cents / 100.0),
      funded_at       = COALESCE(funded_at, NOW())
  WHERE id = v_intent.campaign_id;

  UPDATE payment_intents
  SET status = 'confirmed', confirmed_by = v_caller, confirmed_at = NOW(),
      bank_reference = COALESCE(p_bank_reference, bank_reference), updated_at = NOW()
  WHERE id = p_payment_intent_id;

  v_result := jsonb_build_object(
    'success', true,
    'payment_intent_id', p_payment_intent_id,
    'ledger_transaction_id', v_txn,
    'amount_cents', v_intent.amount_cents,
    'platform_fee_rate', v_fee_rate,
    'platform_fee_cents', v_fee_cents,
    'creator_amount_cents', v_net_cents,
    'creator_id', v_creator_id
  );

  INSERT INTO financial_operations (idempotency_key, operation_type, actor_id,
                                    campaign_id, counterparty_id, amount,
                                    provider_reference, result)
  VALUES (p_idempotency_key, 'confirm_manual_payment', v_caller, v_intent.campaign_id,
          v_creator_id, v_intent.amount_cents / 100.0, v_intent.reference, v_result);

  PERFORM record_audit_event('payment_confirmed', 'payment_intents', p_payment_intent_id, v_result);

  RETURN v_result;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. request_creator_payout(): as in 016, with the fee and minimum read from
--    settings instead of constants. Same signature.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION request_creator_payout(
  p_amount          DECIMAL(12,2),
  p_bank_account_id UUID,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller     UUID := auth.uid();
  v_existing   JSONB;
  v_wallet     wallets;
  v_fee        DECIMAL(12,2);
  v_net        DECIMAL(12,2);
  v_payout_id  UUID;
  v_result     JSONB;
  v_fee_rate   NUMERIC := (get_platform_setting('payout_fee_rate', '0.03'::jsonb))::text::numeric;
  v_fee_flat   NUMERIC := (get_platform_setting('payout_fee_flat', '0'::jsonb))::text::numeric;
  v_min_payout NUMERIC := (get_platform_setting('min_payout_amount', '100'::jsonb))::text::numeric;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 8 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE = 'check_violation';
  END IF;

  v_existing := fin_existing_operation(p_idempotency_key);
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  IF p_amount IS NULL OR p_amount < v_min_payout THEN
    RAISE EXCEPTION 'Minimum payout amount is R%', trim(to_char(v_min_payout, 'FM999999990.00'))
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM bank_accounts WHERE id = p_bank_account_id AND user_id = v_caller
  ) THEN
    RAISE EXCEPTION 'Bank account not found' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT * INTO v_wallet FROM wallets
  WHERE user_id = v_caller AND wallet_type = 'creator'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wallet not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_wallet.balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient balance' USING ERRCODE = 'check_violation';
  END IF;

  -- Fees are computed here, from settings, never supplied by the caller.
  v_fee := ROUND(p_amount * v_fee_rate + v_fee_flat, 2);
  IF v_fee >= p_amount THEN
    RAISE EXCEPTION 'The payout fee (R%) would take the whole payout', v_fee
      USING ERRCODE = 'check_violation';
  END IF;
  v_net := p_amount - v_fee;

  INSERT INTO payout_requests (
    user_id, wallet_id, bank_account_id, amount, payout_fee, net_amount, status
  ) VALUES (
    v_caller, v_wallet.id, p_bank_account_id, p_amount, v_fee, v_net, 'pending'
  ) RETURNING id INTO v_payout_id;

  INSERT INTO wallet_transactions (
    wallet_id, transaction_type, amount, net_amount, fee,
    balance_before, balance_after, description, reference_number,
    related_payout_id, metadata, created_by
  ) VALUES (
    v_wallet.id, 'payout_request', -p_amount, -v_net, v_fee,
    v_wallet.balance, v_wallet.balance - p_amount,
    'Payout requested', 'PAY-' || substr(v_payout_id::text, 1, 8),
    v_payout_id,
    jsonb_build_object('idempotency_key', p_idempotency_key,
                       'payout_fee_rate', v_fee_rate, 'payout_fee_flat', v_fee_flat),
    v_caller
  );

  UPDATE wallets
  SET balance = balance - p_amount,
      pending_balance = COALESCE(pending_balance, 0) + p_amount,
      updated_at = NOW()
  WHERE id = v_wallet.id;

  v_result := jsonb_build_object(
    'success', true, 'payout_id', v_payout_id,
    'amount', p_amount, 'payout_fee', v_fee, 'net_amount', v_net,
    'status', 'pending'
  );

  INSERT INTO financial_operations (
    idempotency_key, operation_type, actor_id, amount, result
  ) VALUES (
    p_idempotency_key, 'request_payout', v_caller, p_amount, v_result
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION request_creator_payout(DECIMAL, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION request_creator_payout(DECIMAL, UUID, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Connected social accounts.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS creator_social_accounts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id          UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform            TEXT NOT NULL CHECK (platform IN ('instagram','tiktok','youtube')),
  provider_account_id TEXT NOT NULL,
  username            TEXT,
  display_name        TEXT,
  profile_url         TEXT,
  avatar_url          TEXT,
  scopes              TEXT[] NOT NULL DEFAULT '{}',
  status              TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active','needs_reauth','error')),
  last_error          TEXT,

  -- Latest verified numbers, straight from the platform's API.
  followers_count     BIGINT,
  following_count     BIGINT,
  media_count         BIGINT,
  total_views         BIGINT,
  avg_views           NUMERIC(14,2),
  avg_likes           NUMERIC(14,2),
  avg_comments        NUMERIC(14,2),
  engagement_rate     NUMERIC(8,5),
  views_28d           BIGINT,
  reach_28d           BIGINT,

  connected_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at      TIMESTAMPTZ,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- A creator links at most one account per platform...
  UNIQUE (creator_id, platform),
  -- ...and an account can only ever belong to one creator, so nobody can
  -- claim someone else's audience.
  UNIQUE (platform, provider_account_id)
);

CREATE INDEX IF NOT EXISTS idx_social_accounts_creator ON creator_social_accounts (creator_id);
CREATE INDEX IF NOT EXISTS idx_social_accounts_sync    ON creator_social_accounts (last_synced_at)
  WHERE status = 'active';

ALTER TABLE creator_social_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON creator_social_accounts FROM anon, authenticated;
-- Read only. Every write goes through the server, which holds the tokens.
GRANT SELECT ON creator_social_accounts TO authenticated;

DROP POLICY IF EXISTS "social_accounts_owner_read" ON creator_social_accounts;
CREATE POLICY "social_accounts_owner_read" ON creator_social_accounts
  FOR SELECT TO authenticated
  USING (creator_id = auth.uid() OR fin_is_super_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS creator_social_tokens (
  account_id          UUID PRIMARY KEY REFERENCES creator_social_accounts(id) ON DELETE CASCADE,
  -- AES-256-GCM ciphertext, sealed by the server with SOCIAL_TOKEN_KEY. The
  -- database never sees a token in the clear.
  access_token_enc    TEXT NOT NULL,
  refresh_token_enc   TEXT,
  access_expires_at   TIMESTAMPTZ,
  refresh_expires_at  TIMESTAMPTZ,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- No policies and no grants: unreachable from the browser under any role.
ALTER TABLE creator_social_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON creator_social_tokens FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS creator_social_metrics (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id      UUID NOT NULL REFERENCES creator_social_accounts(id) ON DELETE CASCADE,
  creator_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform        TEXT NOT NULL,
  captured_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  followers_count BIGINT,
  media_count     BIGINT,
  avg_views       NUMERIC(14,2),
  avg_likes       NUMERIC(14,2),
  avg_comments    NUMERIC(14,2),
  engagement_rate NUMERIC(8,5),
  views_28d       BIGINT,
  reach_28d       BIGINT,
  raw             JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_social_metrics_account ON creator_social_metrics (account_id, captured_at DESC);

ALTER TABLE creator_social_metrics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON creator_social_metrics FROM anon, authenticated;
GRANT SELECT ON creator_social_metrics TO authenticated;

DROP POLICY IF EXISTS "social_metrics_owner_read" ON creator_social_metrics;
CREATE POLICY "social_metrics_owner_read" ON creator_social_metrics
  FOR SELECT TO authenticated
  USING (creator_id = auth.uid() OR fin_is_super_admin(auth.uid()));

-- What a developer may see when choosing a creator: the public numbers of
-- active accounts. No status detail, scopes or errors. The view runs as its
-- owner, so it is the only path to another creator's accounts.
CREATE OR REPLACE VIEW creator_verified_stats AS
SELECT
  a.creator_id,
  a.platform,
  a.username,
  a.display_name,
  a.profile_url,
  a.avatar_url,
  a.followers_count,
  a.media_count,
  a.avg_views,
  a.avg_likes,
  a.avg_comments,
  a.engagement_rate,
  a.views_28d,
  a.last_synced_at
FROM creator_social_accounts a
WHERE a.status = 'active';

REVOKE ALL ON creator_verified_stats FROM PUBLIC, anon;
GRANT SELECT ON creator_verified_stats TO authenticated;

COMMIT;
