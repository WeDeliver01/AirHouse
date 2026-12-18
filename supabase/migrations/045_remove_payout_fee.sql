-- ============================================================================
-- 045_remove_payout_fee.sql
--
-- Creator payouts no longer carry a fee. A creator receives the full amount
-- they withdraw.
--
--   * request_creator_payout() records no fee: net_amount = amount.
--   * Payout requests still pending get their fee waived, so nobody already
--     in the queue is charged one.
--   * process_payout_request() writes no "Payout fee" wallet row when the
--     fee is zero.
--   * post_ledger_transaction() skips zero-amount legs. ledger_entries
--     refuses amount_cents = 0, so without this a fee-free payout (or a 0%
--     campaign split) could not be posted at all.
--   * The payout_fee_rate and payout_fee_flat settings are removed, along
--     with their validation and their place in the public settings read.
--
-- Historic payouts keep the fee they were charged; nothing is rewritten.
-- Safe to re-run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Ledger: skip zero legs. Same signature and contract as 022.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION post_ledger_transaction(
  p_legs           JSONB,
  p_event_type     TEXT,
  p_campaign_id    UUID DEFAULT NULL,
  p_counterparty_id UUID DEFAULT NULL,
  p_reference      TEXT DEFAULT NULL,
  p_metadata       JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_txn     UUID := gen_random_uuid();
  v_debits  BIGINT := 0;
  v_credits BIGINT := 0;
  v_legs    INT := 0;
  v_leg     JSONB;
BEGIN
  IF jsonb_typeof(p_legs) <> 'array' THEN
    RAISE EXCEPTION 'A ledger transaction needs at least two legs'
      USING ERRCODE = 'check_violation';
  END IF;

  FOR v_leg IN SELECT * FROM jsonb_array_elements(p_legs) LOOP
    IF (v_leg->>'amount_cents')::BIGINT < 0 THEN
      RAISE EXCEPTION 'Ledger legs cannot be negative' USING ERRCODE = 'check_violation';
    END IF;
    CONTINUE WHEN (v_leg->>'amount_cents')::BIGINT = 0;
    v_legs := v_legs + 1;
    IF (v_leg->>'direction') = 'debit' THEN
      v_debits := v_debits + (v_leg->>'amount_cents')::BIGINT;
    ELSE
      v_credits := v_credits + (v_leg->>'amount_cents')::BIGINT;
    END IF;
  END LOOP;

  IF v_legs < 2 THEN
    RAISE EXCEPTION 'A ledger transaction needs at least two legs'
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_debits <> v_credits THEN
    RAISE EXCEPTION 'Ledger transaction does not balance: debits %, credits %',
      v_debits, v_credits USING ERRCODE = 'check_violation';
  END IF;

  FOR v_leg IN SELECT * FROM jsonb_array_elements(p_legs) LOOP
    CONTINUE WHEN (v_leg->>'amount_cents')::BIGINT = 0;
    INSERT INTO ledger_entries (
      transaction_id, account_code, direction, amount_cents,
      event_type, campaign_id, counterparty_id, actor_id, reference, metadata
    ) VALUES (
      v_txn,
      v_leg->>'account',
      v_leg->>'direction',
      (v_leg->>'amount_cents')::BIGINT,
      p_event_type, p_campaign_id,
      COALESCE((v_leg->>'counterparty_id')::UUID, p_counterparty_id),
      auth.uid(), p_reference, p_metadata
    );
  END LOOP;

  RETURN v_txn;
END;
$$;

REVOKE ALL ON FUNCTION post_ledger_transaction(JSONB, TEXT, UUID, UUID, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Requesting a payout: no fee.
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
  v_payout_id  UUID;
  v_result     JSONB;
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

  -- No payout fee: the creator receives the full amount requested.
  INSERT INTO payout_requests (
    user_id, wallet_id, bank_account_id, amount, payout_fee, net_amount, status
  ) VALUES (
    v_caller, v_wallet.id, p_bank_account_id, p_amount, 0, p_amount, 'pending'
  ) RETURNING id INTO v_payout_id;

  INSERT INTO wallet_transactions (
    wallet_id, transaction_type, amount, net_amount, fee,
    balance_before, balance_after, description, reference_number,
    related_payout_id, metadata, created_by
  ) VALUES (
    v_wallet.id, 'payout_request', -p_amount, -p_amount, 0,
    v_wallet.balance, v_wallet.balance - p_amount,
    'Payout requested', 'PAY-' || substr(v_payout_id::text, 1, 8),
    v_payout_id,
    jsonb_build_object('idempotency_key', p_idempotency_key),
    v_caller
  );

  UPDATE wallets
  SET balance = balance - p_amount,
      pending_balance = COALESCE(pending_balance, 0) + p_amount,
      updated_at = NOW()
  WHERE id = v_wallet.id;

  v_result := jsonb_build_object(
    'success', true, 'payout_id', v_payout_id,
    'amount', p_amount, 'payout_fee', 0, 'net_amount', p_amount,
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
-- 3. Waive the fee on payouts already waiting for approval.
-- ----------------------------------------------------------------------------

UPDATE payout_requests
SET payout_fee = 0, net_amount = amount
WHERE status = 'pending' AND payout_fee <> 0;

-- ----------------------------------------------------------------------------
-- 4. Approving a payout: as in 023, without a zero "Payout fee" row.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION process_payout_request(
  p_payout_id          UUID,
  p_action             TEXT,
  p_notes              TEXT,
  p_idempotency_key    TEXT,
  p_provider_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller     UUID := auth.uid();
  v_existing   JSONB;
  v_payout     payout_requests;
  v_wallet     wallets;
  v_gross      BIGINT;
  v_fee        BIGINT;
  v_net        BIGINT;
  v_txn        UUID;
  v_result     JSONB;
BEGIN
  IF v_caller IS NULL OR NOT fin_is_super_admin(v_caller) THEN
    RAISE EXCEPTION 'Only super admins may process payouts'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_action NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'Action must be approve or reject' USING ERRCODE = 'check_violation';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 8 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE = 'check_violation';
  END IF;

  v_existing := fin_existing_operation(p_idempotency_key);
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  SELECT * INTO v_payout FROM payout_requests WHERE id = p_payout_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout request not found' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_payout.user_id = v_caller THEN
    RAISE EXCEPTION 'You may not action your own payout request'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_payout.status <> 'pending' THEN
    RAISE EXCEPTION 'Payout is not pending' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_wallet FROM wallets WHERE id = v_payout.wallet_id FOR UPDATE;

  v_gross := ROUND(v_payout.amount * 100);
  v_fee   := ROUND(v_payout.payout_fee * 100);
  v_net   := v_gross - v_fee;

  IF p_action = 'approve' THEN
    -- Cash leaves the bank. Payouts carry no fee since 045; a zero fee leg
    -- is skipped by post_ledger_transaction().
    v_txn := post_ledger_transaction(
      jsonb_build_array(
        jsonb_build_object('account','creator_payable','direction','debit',  'amount_cents', v_gross,
                           'counterparty_id', v_payout.user_id),
        jsonb_build_object('account','bank',           'direction','credit', 'amount_cents', v_net),
        jsonb_build_object('account','payout_fee',     'direction','credit', 'amount_cents', v_fee)
      ),
      'payout_settled', NULL, v_payout.user_id,
      COALESCE(p_provider_reference, 'PAY-' || substr(p_payout_id::text, 1, 8)),
      jsonb_build_object('payout_id', p_payout_id)
    );

    UPDATE payout_requests
    SET status = 'processing', processed_by = v_caller, processed_at = NOW(),
        payment_reference = p_provider_reference, notes = p_notes
    WHERE id = p_payout_id;

    UPDATE wallets
    SET pending_balance = GREATEST(COALESCE(pending_balance, 0) - v_payout.amount, 0),
        total_withdrawn = COALESCE(total_withdrawn, 0) + (v_net / 100.0),
        updated_at = NOW()
    WHERE id = v_wallet.id;

    IF v_fee > 0 THEN
      INSERT INTO wallet_transactions (
        wallet_id, transaction_type, amount, net_amount, fee,
        balance_before, balance_after, description, reference_number,
        related_payout_id, metadata, created_by
      ) VALUES (
        v_wallet.id, 'payout_fee', -(v_fee / 100.0), -(v_fee / 100.0), v_fee / 100.0,
        v_wallet.balance, v_wallet.balance,
        'Payout fee', 'PAY-' || substr(p_payout_id::text, 1, 8) || '-FEE',
        p_payout_id,
        jsonb_build_object('idempotency_key', p_idempotency_key, 'ledger_transaction_id', v_txn),
        v_caller
      );
    END IF;

    v_result := jsonb_build_object('success', true, 'status', 'processing',
                                   'payout_id', p_payout_id, 'ledger_transaction_id', v_txn);
  ELSE
    -- Nothing was ever posted for the request, so rejection posts nothing
    -- either; it simply returns the hold to the available balance.
    UPDATE wallets
    SET balance = balance + v_payout.amount,
        pending_balance = GREATEST(COALESCE(pending_balance, 0) - v_payout.amount, 0),
        updated_at = NOW()
    WHERE id = v_wallet.id;

    INSERT INTO wallet_transactions (
      wallet_id, transaction_type, amount, net_amount,
      balance_before, balance_after, description, reference_number,
      related_payout_id, metadata, created_by
    ) VALUES (
      v_wallet.id, 'refund', v_payout.amount, v_payout.amount,
      v_wallet.balance, v_wallet.balance + v_payout.amount,
      'Payout request rejected', 'PAY-' || substr(p_payout_id::text, 1, 8) || '-REF',
      p_payout_id,
      jsonb_build_object('idempotency_key', p_idempotency_key, 'reason', p_notes),
      v_caller
    );

    UPDATE payout_requests
    SET status = 'cancelled', processed_by = v_caller, processed_at = NOW(),
        failure_reason = p_notes, notes = p_notes
    WHERE id = p_payout_id;

    v_result := jsonb_build_object('success', true, 'status', 'cancelled', 'payout_id', p_payout_id);
  END IF;

  INSERT INTO financial_operations (idempotency_key, operation_type, actor_id,
                                    counterparty_id, amount, provider_reference, result)
  VALUES (p_idempotency_key, 'process_payout', v_caller, v_payout.user_id,
          v_payout.amount, p_provider_reference, v_result);

  PERFORM record_audit_event('payout_' || p_action || 'd', 'payout_requests',
                             p_payout_id, v_result);

  RETURN v_result;
END;
$$;


-- ----------------------------------------------------------------------------
-- 5. Settings: the payout fee is gone.
-- ----------------------------------------------------------------------------

DELETE FROM platform_settings WHERE key IN ('payout_fee_rate', 'payout_fee_flat');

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

  IF p_key IN ('platform_fee_rate', 'min_payout_amount') THEN
    IF jsonb_typeof(p_value) <> 'number' THEN
      RAISE EXCEPTION '% must be a number', p_key USING ERRCODE = 'check_violation';
    END IF;
    v_num := (p_value #>> '{}')::numeric;

    IF p_key = 'platform_fee_rate' AND (v_num < 0 OR v_num > 0.9) THEN
      RAISE EXCEPTION 'The platform share must be between 0%% and 90%%'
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
    'min_payout_amount',     COALESCE(get_platform_setting('min_payout_amount', '100'::jsonb), '100'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION get_public_signup_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_public_signup_settings() TO anon, authenticated;

COMMIT;
