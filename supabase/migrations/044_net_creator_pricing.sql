-- ============================================================================
-- 044_net_creator_pricing.sql
--
-- Creator rate-card prices become NET: the amount the creator takes home.
-- The developer pays that price with the platform share added on top, so a
-- creator is never shown, and never receives, less than the price they set.
--
--   developer price = CEIL(net / (1 - platform_fee_rate))   (per unit, cents)
--   platform share  = developer price - net
--
-- With the default 2.7% share, a R500.00 reel costs the developer R513.88
-- and pays the creator exactly R500.00. The share stays "2.7% of what the
-- developer pays", the same definition admins set in Settings.
--
-- Also closes two holes:
--
--   * checkout_campaign_cart() summed the prices stored on cart items, and a
--     developer writes those rows directly. Anyone could book a creator for
--     R1. Checkout now prices every line from the creator's live rate card
--     and ignores the stored price.
--
--   * Developers may UPDATE their own campaigns, and 043 added
--     campaigns.platform_fee_rate, which confirm_manual_payment() honours.
--     A developer could have zeroed the platform share before paying. Only a
--     super admin may now set it.
--
-- confirm_manual_payment() pays the creator the net amount fixed at checkout,
-- unless an admin has since set a campaign-specific share.
--
-- Safe to re-run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Only super admins may set a campaign's platform share.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION guard_campaign_fee_rate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller UUID := auth.uid();
BEGIN
  -- No caller = service role or a migration; those are trusted.
  IF v_caller IS NULL OR fin_is_super_admin(v_caller) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.platform_fee_rate IS NOT NULL THEN
    RAISE EXCEPTION 'Only super admins may set a campaign''s payment split'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.platform_fee_rate IS DISTINCT FROM OLD.platform_fee_rate THEN
    RAISE EXCEPTION 'Only super admins may change a campaign''s payment split'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_guard_campaign_fee_rate ON campaigns;
CREATE TRIGGER trigger_guard_campaign_fee_rate
  BEFORE INSERT OR UPDATE ON campaigns
  FOR EACH ROW EXECUTE FUNCTION guard_campaign_fee_rate();

-- ----------------------------------------------------------------------------
-- 2. The one formula, used by checkout and mirrored in src/lib/pricing.js.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION developer_price_cents(p_net_cents BIGINT, p_rate NUMERIC)
RETURNS BIGINT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_rate IS NULL OR p_rate <= 0 THEN p_net_cents
    ELSE CEIL(p_net_cents / (1 - p_rate))::BIGINT
  END;
$$;

GRANT EXECUTE ON FUNCTION developer_price_cents(BIGINT, NUMERIC) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Checkout, priced from the rate card. Same signature as 030.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION checkout_campaign_cart(
  p_cart_id            UUID,
  p_title              TEXT,
  p_property_name      TEXT,
  p_property_location  TEXT,
  p_idempotency_key    TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller        UUID := auth.uid();
  v_existing      JSONB;
  v_cart          campaign_carts;
  v_rate          NUMERIC;
  v_items         JSONB;
  v_net_cents     BIGINT;
  v_gross_cents   BIGINT;
  v_fee_cents     BIGINT;
  v_bad_lines     INT;
  v_campaign_id   UUID;
  v_intent        JSONB;
  v_result        JSONB;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_idempotency_key IS NULL OR length(p_idempotency_key) < 8 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE = 'check_violation';
  END IF;
  IF p_title IS NULL OR length(trim(p_title)) = 0 THEN
    RAISE EXCEPTION 'A campaign title is required' USING ERRCODE = 'check_violation';
  END IF;

  v_existing := fin_existing_operation(p_idempotency_key);
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('replayed', true);
  END IF;

  SELECT * INTO v_cart FROM campaign_carts WHERE id = p_cart_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cart not found' USING ERRCODE = 'no_data_found';
  END IF;
  IF v_cart.developer_id <> v_caller THEN
    RAISE EXCEPTION 'Only the cart owner may check it out' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_cart.status <> 'draft' THEN
    RAISE EXCEPTION 'This cart has already been checked out' USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM campaign_cart_items WHERE cart_id = p_cart_id) THEN
    RAISE EXCEPTION 'Cart is empty' USING ERRCODE = 'check_violation';
  END IF;

  -- Every line must still be on this creator's live rate card.
  SELECT count(*) INTO v_bad_lines
  FROM campaign_cart_items i
  LEFT JOIN creator_rate_cards r
    ON r.id = i.rate_card_id AND r.creator_id = v_cart.creator_id AND r.is_active
  WHERE i.cart_id = p_cart_id AND r.id IS NULL;

  IF v_bad_lines > 0 THEN
    RAISE EXCEPTION 'Some items are no longer offered by this creator. Remove them and try again.'
      USING ERRCODE = 'check_violation';
  END IF;

  v_rate := (get_platform_setting('platform_fee_rate', '0.027'::jsonb))::text::numeric;

  -- Priced here, from the rate card. The price stored on the cart line is
  -- never trusted.
  SELECT
    SUM(i.quantity * r.unit_price_cents),
    SUM(i.quantity * developer_price_cents(r.unit_price_cents, v_rate)),
    jsonb_agg(jsonb_build_object(
      'platform', r.platform, 'deliverable_type', r.deliverable_type,
      'label', r.label, 'quantity', i.quantity
    ))
  INTO v_net_cents, v_gross_cents, v_items
  FROM campaign_cart_items i
  JOIN creator_rate_cards r ON r.id = i.rate_card_id
  WHERE i.cart_id = p_cart_id;

  v_fee_cents := v_gross_cents - v_net_cents;

  INSERT INTO campaigns (
    developer_id, title, property_name, property_location,
    total_budget, platform_fee, creator_budget, status, deliverables
  ) VALUES (
    v_caller, p_title, p_property_name, p_property_location,
    v_gross_cents / 100.0, v_fee_cents / 100.0, v_net_cents / 100.0, 'invited', v_items
  ) RETURNING id INTO v_campaign_id;

  -- What the creator agreed to is what they are paid: the net amount.
  INSERT INTO campaign_assignments (campaign_id, creator_id, agreed_deliverables, agreed_budget, creator_referral_code)
  VALUES (v_campaign_id, v_cart.creator_id, v_items, v_net_cents / 100.0,
          'CART-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 10)));

  UPDATE campaign_carts
  SET status = 'checked_out', campaign_id = v_campaign_id, checked_out_at = NOW()
  WHERE id = p_cart_id;

  v_intent := create_payment_intent(v_campaign_id, v_gross_cents, p_idempotency_key || '-intent');

  v_result := jsonb_build_object(
    'success', true,
    'cart_id', p_cart_id,
    'campaign_id', v_campaign_id,
    'subtotal_cents', v_gross_cents,
    'platform_fee_rate', v_rate,
    'platform_fee_cents', v_fee_cents,
    'creator_amount_cents', v_net_cents,
    'payment_intent', v_intent
  );

  INSERT INTO financial_operations (idempotency_key, operation_type, actor_id,
                                    campaign_id, counterparty_id, amount, result)
  VALUES (p_idempotency_key, 'cart_checkout', v_caller, v_campaign_id,
          v_cart.creator_id, v_gross_cents / 100.0, v_result);

  PERFORM record_audit_event('cart_checked_out', 'campaigns', v_campaign_id, v_result);

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION checkout_campaign_cart(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION checkout_campaign_cart(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. confirm_manual_payment(): as in 043, but the creator's amount is the
--    net fixed at checkout unless an admin set a campaign-specific share.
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
  v_campaign   campaigns;
  v_creator_id UUID;
  v_assignees  INT;
  v_fee_rate   NUMERIC;
  v_checkout   JSONB;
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

  SELECT * INTO v_campaign FROM campaigns WHERE id = v_intent.campaign_id;

  SELECT result INTO v_checkout FROM financial_operations
  WHERE operation_type = 'cart_checkout' AND campaign_id = v_intent.campaign_id
  ORDER BY created_at DESC LIMIT 1;

  IF v_campaign.platform_fee_rate IS NOT NULL THEN
    -- An admin set this campaign's share explicitly.
    v_fee_rate  := v_campaign.platform_fee_rate;
    v_fee_cents := ROUND(v_intent.amount_cents * v_fee_rate);
    v_net_cents := v_intent.amount_cents - v_fee_cents;
  ELSIF v_checkout IS NOT NULL
        AND (v_checkout->>'creator_amount_cents')::BIGINT BETWEEN 0 AND v_intent.amount_cents THEN
    -- Booked from a rate card: the creator gets exactly their price.
    v_net_cents := (v_checkout->>'creator_amount_cents')::BIGINT;
    v_fee_cents := v_intent.amount_cents - v_net_cents;
    v_fee_rate  := CASE WHEN v_intent.amount_cents > 0
                        THEN ROUND(v_fee_cents::numeric / v_intent.amount_cents, 5) ELSE 0 END;
  ELSE
    v_fee_rate  := (get_platform_setting('platform_fee_rate', '0.027'::jsonb))::text::numeric;
    v_fee_cents := ROUND(v_intent.amount_cents * v_fee_rate);
    v_net_cents := v_intent.amount_cents - v_fee_cents;
  END IF;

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

UPDATE platform_settings SET description =
  'Platform share of what a developer pays (0.027 = 2.7%). Creators set net prices; developers pay net / (1 - share). Can be overridden per campaign until it is paid.'
WHERE key = 'platform_fee_rate';

COMMIT;
