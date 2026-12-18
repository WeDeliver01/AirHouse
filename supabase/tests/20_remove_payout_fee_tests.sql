-- Migration 045: payouts carry no fee.

\set ON_ERROR_STOP on

-- ssf-payout-0002 (from 18) is still pending with a R20 fee.
\ir ../migrations/045_remove_payout_fee.sql

\echo '--- NO PAYOUT FEE: SETTINGS (045) ---'

DO $$
DECLARE
  admin UUID := '44444444-4444-4444-8444-444444444444';
  res TEXT; j JSONB;
BEGIN
  PERFORM ssf_check('The payout fee settings are gone',
    NOT EXISTS (SELECT 1 FROM platform_settings WHERE key IN ('payout_fee_rate', 'payout_fee_flat')));

  res := try_sql(admin, $q$SELECT set_platform_setting('payout_fee_rate', '0.03'::jsonb)::text$q$);
  PERFORM ssf_check('A payout fee can no longer be set', res LIKE 'ERR:Unknown setting%');

  j := get_public_signup_settings();
  PERFORM ssf_check('The public settings no longer mention a payout fee',
    NOT (j ? 'payout_fee_rate') AND NOT (j ? 'payout_fee_flat') AND j ? 'min_payout_amount');
END $$;

\echo '--- NO PAYOUT FEE: REQUESTS AND APPROVAL (045) ---'

DO $$
DECLARE
  admin   UUID := '44444444-4444-4444-8444-444444444444';
  creator UUID := '22222222-2222-4222-8222-222222222222';
  v_old UUID; v_new UUID; res TEXT; j JSONB;
  v_fee DECIMAL; v_net DECIMAL; withdrawn_before DECIMAL; withdrawn_after DECIMAL;
BEGIN
  SELECT (result->>'payout_id')::uuid INTO v_old FROM financial_operations WHERE idempotency_key = 'ssf-payout-0002';
  SELECT payout_fee, net_amount INTO v_fee, v_net FROM payout_requests WHERE id = v_old;
  PERFORM ssf_check('A pending payout has its fee waived', v_fee = 0 AND v_net = 200.00);

  res := try_sql(creator,
    $q$SELECT request_creator_payout(250, 'bbbbbbbb-0000-4000-8000-000000000001', 'np-payout-0001')::text$q$);
  PERFORM ssf_check('A new payout request succeeds', res LIKE 'OK:%"success": true%');
  SELECT (result->>'payout_id')::uuid INTO v_new FROM financial_operations WHERE idempotency_key = 'np-payout-0001';

  SELECT payout_fee, net_amount INTO v_fee, v_net FROM payout_requests WHERE id = v_new;
  PERFORM ssf_check('A new payout carries no fee', v_fee = 0 AND v_net = 250.00);
  PERFORM ssf_check('The wallet row records no fee',
    (SELECT wt.fee FROM wallet_transactions wt WHERE wt.related_payout_id = v_new AND wt.transaction_type = 'payout_request') = 0);

  SELECT total_withdrawn INTO withdrawn_before FROM wallets WHERE user_id = creator AND wallet_type = 'creator';
  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  j := process_payout_request(v_new, 'approve', NULL, 'np-approve-0001', 'BANK-REF');
  SELECT total_withdrawn INTO withdrawn_after FROM wallets WHERE user_id = creator AND wallet_type = 'creator';

  PERFORM ssf_check('A fee-free payout can be approved', (j->>'success')::boolean);
  PERFORM ssf_check('The creator is paid the full R250', COALESCE(withdrawn_after, 0) - COALESCE(withdrawn_before, 0) = 250.00);
  PERFORM ssf_check('No fee leg is posted',
    (SELECT count(*) FROM ledger_entries WHERE transaction_id = (j->>'ledger_transaction_id')::uuid) = 2);
  PERFORM ssf_check('No "Payout fee" wallet row is written',
    NOT EXISTS (SELECT 1 FROM wallet_transactions WHERE related_payout_id = v_new AND transaction_type = 'payout_fee'));

  j := process_payout_request(v_old, 'approve', NULL, 'np-approve-0002', 'BANK-REF-2');
  PERFORM ssf_check('The waived pending payout is approved for the full R200',
    (SELECT sum(amount_cents) FROM ledger_entries
      WHERE transaction_id = (j->>'ledger_transaction_id')::uuid AND account_code = 'bank') = 20000);
  PERFORM ssf_check('The ledger still balances', ledger_is_balanced());
END $$;

\echo '--- LEDGER: ZERO LEGS (045) ---'

DO $$
DECLARE res TEXT;
BEGIN
  res := try_sql('44444444-4444-4444-8444-444444444444', $q$SELECT post_ledger_transaction(
    '[{"account":"bank","direction":"debit","amount_cents":100},
      {"account":"platform_fee","direction":"credit","amount_cents":0}]'::jsonb, 'test')::text$q$);
  PERFORM ssf_check('A transaction with only one real leg is refused', res LIKE 'ERR:A ledger transaction needs at least two legs%');

  res := try_sql('44444444-4444-4444-8444-444444444444', $q$SELECT post_ledger_transaction(
    '[{"account":"bank","direction":"debit","amount_cents":-100},
      {"account":"platform_fee","direction":"credit","amount_cents":-100}]'::jsonb, 'test')::text$q$);
  PERFORM ssf_check('Negative legs are refused', res LIKE 'ERR:Ledger legs cannot be negative%');
END $$;

-- A 0% campaign split used to fail on its zero platform-fee leg.
DELETE FROM campaign_cart_items WHERE cart_id = 'dddddddd-0000-4000-8000-000000000045';
INSERT INTO campaign_cart_items (cart_id, rate_card_id, platform, deliverable_type, label, quantity, unit_price_cents)
VALUES ('dddddddd-0000-4000-8000-000000000045','eeeeeeee-0000-4000-8000-000000000044','instagram','reel','Instagram Reel',1,50000);

DO $$
DECLARE
  admin UUID := '44444444-4444-4444-8444-444444444444';
  dev   UUID := '55555555-5555-4555-8555-555555555555';
  j JSONB; v_campaign UUID; v_intent UUID;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', dev::text, true);
  j := checkout_campaign_cart('dddddddd-0000-4000-8000-000000000045','Zero Split','P','L','np-checkout-0005');
  v_campaign := (j->>'campaign_id')::UUID;
  v_intent   := (j->'payment_intent'->>'payment_intent_id')::UUID;

  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  PERFORM set_campaign_fee_rate(v_campaign, 0);
  j := confirm_manual_payment(v_intent, 'ZERO-REF', 'np-confirm-0005');
  PERFORM ssf_check('A 0% split can be confirmed', (j->>'platform_fee_cents')::BIGINT = 0);
  PERFORM ssf_check('The ledger still balances after a 0% split', ledger_is_balanced());
END $$;
