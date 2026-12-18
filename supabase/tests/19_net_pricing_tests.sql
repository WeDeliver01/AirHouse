-- Migration 044: net creator pricing, checkout priced from the rate card,
-- and the campaign split guard.

\set ON_ERROR_STOP on

\ir ../migrations/044_net_creator_pricing.sql

\echo '--- NET PRICING: FORMULA (044) ---'

DO $$
BEGIN
  PERFORM ssf_check('R500 net at 2.7% costs the developer R513.88',
    developer_price_cents(50000, 0.027) = 51388);
  PERFORM ssf_check('A 0% share leaves the price unchanged',
    developer_price_cents(50000, 0) = 50000);
  PERFORM ssf_check('Gross-up always rounds up, never short-changing the creator',
    developer_price_cents(1, 0.5) = 2 AND developer_price_cents(3, 0.1) = 4);
END $$;

DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
  PERFORM set_platform_setting('platform_fee_rate', '0.027'::jsonb);
END $$;

INSERT INTO creator_rate_cards (id, creator_id, platform, deliverable_type, label, unit_price_cents)
VALUES ('eeeeeeee-0000-4000-8000-000000000044','33333333-3333-4333-8333-333333333333','instagram','reel','Instagram Reel',50000),
       ('eeeeeeee-0000-4000-8000-000000000045','33333333-3333-4333-8333-333333333333','tiktok','video','TikTok Video',20000),
       ('eeeeeeee-0000-4000-8000-000000000046','22222222-2222-4222-8222-222222222222','instagram','story','Instagram Story',100)
ON CONFLICT DO NOTHING;

-- The developer has written R1 as the price of each line.
INSERT INTO campaign_carts (id, developer_id, creator_id, status)
VALUES ('dddddddd-0000-4000-8000-000000000044','55555555-5555-4555-8555-555555555555',
        '33333333-3333-4333-8333-333333333333','draft');

INSERT INTO campaign_cart_items (cart_id, rate_card_id, platform, deliverable_type, label, quantity, unit_price_cents)
VALUES ('dddddddd-0000-4000-8000-000000000044','eeeeeeee-0000-4000-8000-000000000044','instagram','reel','Instagram Reel',2,100),
       ('dddddddd-0000-4000-8000-000000000044','eeeeeeee-0000-4000-8000-000000000045','tiktok','video','TikTok Video',1,100);

\echo '--- NET PRICING: CHECKOUT (044) ---'

DO $$
DECLARE
  admin UUID := '44444444-4444-4444-8444-444444444444';
  dev   UUID := '55555555-5555-4555-8555-555555555555';
  creator UUID := '33333333-3333-4333-8333-333333333333';
  j JSONB; res TEXT; v_campaign UUID; v_intent UUID;
  bal_before DECIMAL; bal_after DECIMAL;
  c campaigns;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', dev::text, true);
  j := checkout_campaign_cart('dddddddd-0000-4000-8000-000000000044','Net Test','Prop','Loc','np-checkout-0001');
  v_campaign := (j->>'campaign_id')::UUID;
  v_intent   := (j->'payment_intent'->>'payment_intent_id')::UUID;

  -- 2 x R500 + 1 x R200 = R1,200 net. Gross: 2 x 51388 + 20555 = 123331.
  PERFORM ssf_check('The price written on the cart is ignored',
    (j->>'creator_amount_cents')::BIGINT = 120000);
  PERFORM ssf_check('The developer pays each line grossed up (R1,233.31)',
    (j->>'subtotal_cents')::BIGINT = 123331);
  PERFORM ssf_check('The platform share is the difference (R33.31)',
    (j->>'platform_fee_cents')::BIGINT = 3331);
  PERFORM ssf_check('The payment intent is for the grossed-up total',
    (SELECT amount_cents FROM payment_intents WHERE id = v_intent) = 123331);

  SELECT * INTO c FROM campaigns WHERE id = v_campaign;
  PERFORM ssf_check('The campaign records gross, share and net',
    c.total_budget = 1233.31 AND c.platform_fee = 33.31 AND c.creator_budget = 1200.00);
  PERFORM ssf_check('The creator agreed to their own price',
    (SELECT agreed_budget FROM campaign_assignments WHERE campaign_id = v_campaign) = 1200.00);
  PERFORM ssf_check('Agreed deliverables carry no prices',
    NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.deliverables) e WHERE e ? 'unit_price_cents'));

  -- The split guard.
  res := try_sql(dev, format($q$UPDATE campaigns SET platform_fee_rate = 0 WHERE id = '%s' RETURNING 'x'$q$, v_campaign));
  PERFORM ssf_check('A developer cannot zero their campaign''s split', res LIKE 'ERR:Only super admins may change%');
  res := try_sql(dev, format($q$UPDATE campaigns SET title = 'Renamed' WHERE id = '%s' RETURNING title$q$, v_campaign));
  PERFORM ssf_check('A developer can still edit the rest of their campaign', res = 'OK:Renamed');
  res := try_sql(dev, format($q$INSERT INTO campaigns (developer_id, title, total_budget, platform_fee_rate)
                                VALUES ('%s', 'Sneaky', 100, 0) RETURNING 'x'$q$, dev));
  PERFORM ssf_check('A developer cannot create a campaign with its own split', res LIKE 'ERR:Only super admins may set%');

  -- Confirmation pays the creator exactly their price.
  SELECT balance INTO bal_before FROM wallets WHERE user_id = creator AND wallet_type = 'creator';
  PERFORM set_config('request.jwt.claim.sub', admin::text, true);
  j := confirm_manual_payment(v_intent, 'NP-REF', 'np-confirm-0001');
  SELECT balance INTO bal_after FROM wallets WHERE user_id = creator AND wallet_type = 'creator';

  PERFORM ssf_check('The creator is credited exactly R1,200', bal_after - bal_before = 1200.00);
  PERFORM ssf_check('The platform keeps R33.31', (j->>'platform_fee_cents')::BIGINT = 3331);
  PERFORM ssf_check('The ledger still balances', ledger_is_balanced());
  PERFORM ssf_check('The paid campaign keeps its net creator budget',
    (SELECT creator_budget FROM campaigns WHERE id = v_campaign) = 1200.00);
END $$;

\echo '--- NET PRICING: CART LINES MUST MATCH THE RATE CARD (044) ---'

INSERT INTO campaign_carts (id, developer_id, creator_id, status)
VALUES ('dddddddd-0000-4000-8000-000000000045','55555555-5555-4555-8555-555555555555',
        '33333333-3333-4333-8333-333333333333','draft');

DO $$
DECLARE
  dev UUID := '55555555-5555-4555-8555-555555555555';
  res TEXT;
BEGIN
  -- A line with no rate card behind it.
  INSERT INTO campaign_cart_items (id, cart_id, rate_card_id, platform, deliverable_type, label, quantity, unit_price_cents)
  VALUES ('cccccccc-0000-4000-8000-000000000045','dddddddd-0000-4000-8000-000000000045',NULL,'other','other','Custom',1,100);
  res := try_sql(dev, $q$SELECT checkout_campaign_cart('dddddddd-0000-4000-8000-000000000045','X','P','L','np-checkout-0002')::text$q$);
  PERFORM ssf_check('A line not on the rate card is refused', res LIKE 'ERR:Some items are no longer offered%');
  DELETE FROM campaign_cart_items WHERE id = 'cccccccc-0000-4000-8000-000000000045';

  -- A line from another creator's rate card.
  INSERT INTO campaign_cart_items (id, cart_id, rate_card_id, platform, deliverable_type, label, quantity, unit_price_cents)
  VALUES ('cccccccc-0000-4000-8000-000000000046','dddddddd-0000-4000-8000-000000000045',
          'eeeeeeee-0000-4000-8000-000000000046','instagram','story','Instagram Story',1,100);
  res := try_sql(dev, $q$SELECT checkout_campaign_cart('dddddddd-0000-4000-8000-000000000045','X','P','L','np-checkout-0003')::text$q$);
  PERFORM ssf_check('Another creator''s rate card is refused', res LIKE 'ERR:Some items are no longer offered%');
  DELETE FROM campaign_cart_items WHERE id = 'cccccccc-0000-4000-8000-000000000046';

  -- A rate card the creator has switched off.
  UPDATE creator_rate_cards SET is_active = FALSE WHERE id = 'eeeeeeee-0000-4000-8000-000000000045';
  INSERT INTO campaign_cart_items (cart_id, rate_card_id, platform, deliverable_type, label, quantity, unit_price_cents)
  VALUES ('dddddddd-0000-4000-8000-000000000045','eeeeeeee-0000-4000-8000-000000000045','tiktok','video','TikTok Video',1,20000);
  res := try_sql(dev, $q$SELECT checkout_campaign_cart('dddddddd-0000-4000-8000-000000000045','X','P','L','np-checkout-0004')::text$q$);
  PERFORM ssf_check('An inactive rate card is refused', res LIKE 'ERR:Some items are no longer offered%');
  PERFORM ssf_check('The refused cart is still a draft',
    (SELECT status FROM campaign_carts WHERE id = 'dddddddd-0000-4000-8000-000000000045') = 'draft');
END $$;
