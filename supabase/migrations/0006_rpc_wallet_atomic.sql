-- ============================================================================
-- 0006_rpc_wallet_atomic.sql
-- 錢包原子帳務 RPC：
--   fn_topup_atomic         （FIFO 自動抵欠儲值）
--   fn_settle_cash_atomic   （現金結清）
--   fn_partial_pay_atomic   （部分繳費）
--   fn_manual_balance_atomic（手動調帳）
--
-- 統一鎖序：users -> orders（依 created_at ASC / id ASC 建立確定性順序）
-- ============================================================================

-- ----------------------------------------------------------------------------
-- fn_topup_atomic
--   儲值並依 created_at ASC 優先沖銷該生最舊之未結清訂單（FIFO），
--   沖銷完所有舊欠款後，剩餘金額才計入 wallet_balance。
--   回傳 JSONB：{ walletBalance, offsetAmount, walletAdded }
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_topup_atomic(
  p_school_id UUID,
  p_class_id  UUID,
  p_user_id   UUID,
  p_amount    INTEGER,
  p_memo      VARCHAR DEFAULT '現金儲值',
  p_actor_id  UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user            record;
  v_order           record;
  v_balance         INTEGER;
  v_remaining       INTEGER;
  v_debt            INTEGER;
  v_apply           INTEGER;
  v_new_wallet_paid INTEGER;
  v_new_status      VARCHAR(20);
  v_offset_total    INTEGER := 0;
  v_now             TIMESTAMPTZ := now();
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  -- 鎖 users
  SELECT * INTO v_user
    FROM public.users
   WHERE id = p_user_id AND class_id = p_class_id AND school_id = p_school_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  v_balance   := v_user.wallet_balance + p_amount;
  v_remaining := p_amount;

  -- 先記錄儲值流水（餘額快照為儲值後、抵欠前）
  INSERT INTO public.transactions (
    school_id, class_id, user_id, actor_id, order_id, tx_type,
    amount_delta, cash_amount, balance_after, memo, created_at
  ) VALUES (
    p_school_id, p_class_id, p_user_id, p_actor_id, NULL, 'TopUp',
    p_amount, p_amount, v_balance, p_memo, v_now
  );

  -- FIFO 抵欠：鎖定該生所有未結清訂單（依 created_at ASC 為最舊優先）
  FOR v_order IN
    SELECT *
      FROM public.orders
     WHERE school_id = p_school_id
       AND class_id = p_class_id
       AND user_id = p_user_id
       AND is_deleted = false
       AND payment_status IN ('UnpaidCash', 'PartiallyPaid')
     ORDER BY created_at ASC, id ASC
     FOR UPDATE
  LOOP
    v_debt := v_order.total_amount - v_order.treat_discount
              - v_order.wallet_paid - v_order.cash_paid;
    IF v_debt <= 0 THEN
      CONTINUE;
    END IF;

    v_apply := LEAST(v_remaining, v_debt);
    IF v_apply <= 0 THEN
      EXIT;
    END IF;

    v_new_wallet_paid := v_order.wallet_paid + v_apply;
    v_new_status := CASE
      WHEN v_new_wallet_paid + v_order.cash_paid
           >= v_order.total_amount - v_order.treat_discount
      THEN 'Paid'
      ELSE 'PartiallyPaid'
    END;

    UPDATE public.orders
       SET wallet_paid = v_new_wallet_paid,
           payment_status = v_new_status,
           updated_at = v_now
     WHERE id = v_order.id;

    v_balance      := v_balance - v_apply;
    v_remaining    := v_remaining - v_apply;
    v_offset_total := v_offset_total + v_apply;

    INSERT INTO public.transactions (
      school_id, class_id, user_id, actor_id, order_id, tx_type,
      amount_delta, cash_amount, balance_after, memo, created_at
    ) VALUES (
      p_school_id, p_class_id, p_user_id, p_actor_id, v_order.id, 'WalletPay',
      -v_apply, 0, v_balance, '儲值自動抵欠', v_now
    );

    EXIT WHEN v_remaining <= 0;
  END LOOP;

  -- 剩餘金額入帳錢包
  UPDATE public.users
     SET wallet_balance = v_balance
   WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'walletBalance', v_balance,
    'offsetAmount', v_offset_total,
    'walletAdded', v_remaining
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- fn_settle_cash_atomic
--   現金結清指定一或多筆訂單（如整週欠費），更新 cash_paid 與 payment_status。
--   回傳 JSONB：{ settledOrders, cashAmount, walletBalance }
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_settle_cash_atomic(
  p_school_id UUID,
  p_class_id  UUID,
  p_user_id   UUID,
  p_order_ids UUID[],
  p_actor_id  UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user        record;
  v_order       record;
  v_debt        INTEGER;
  v_cash_total  INTEGER := 0;
  v_count       INTEGER := 0;
  v_now         TIMESTAMPTZ := now();
BEGIN
  IF p_order_ids IS NULL OR array_length(p_order_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'EMPTY_ORDER_IDS';
  END IF;

  -- 鎖 users（維持統一鎖序，並取得餘額快照）
  SELECT * INTO v_user
    FROM public.users
   WHERE id = p_user_id AND class_id = p_class_id AND school_id = p_school_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  -- 鎖定並結清訂單（依 created_at ASC 建立確定性順序）
  FOR v_order IN
    SELECT *
      FROM public.orders
     WHERE id = ANY(p_order_ids)
       AND school_id = p_school_id
       AND class_id = p_class_id
       AND user_id = p_user_id
       AND is_deleted = false
     ORDER BY created_at ASC, id ASC
     FOR UPDATE
  LOOP
    v_debt := v_order.total_amount - v_order.treat_discount
              - v_order.wallet_paid - v_order.cash_paid;
    IF v_debt <= 0 THEN
      CONTINUE;
    END IF;

    UPDATE public.orders
       SET cash_paid = cash_paid + v_debt,
           payment_status = 'Paid',
           updated_at = v_now
     WHERE id = v_order.id;

    INSERT INTO public.transactions (
      school_id, class_id, user_id, actor_id, order_id, tx_type,
      amount_delta, cash_amount, balance_after, memo, created_at
    ) VALUES (
      p_school_id, p_class_id, p_user_id, p_actor_id, v_order.id, 'CashSettle',
      0, v_debt, v_user.wallet_balance, '現金結清', v_now
    );

    v_cash_total := v_cash_total + v_debt;
    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'settledOrders', v_count,
    'cashAmount', v_cash_total,
    'walletBalance', v_user.wallet_balance
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- fn_partial_pay_atomic
--   針對單筆未繳訂單登錄部分現金繳費，累加 cash_paid 並自動轉為
--   PartiallyPaid 或 Paid。
--   回傳 JSONB：{ orderId, cashPaid, paymentStatus }
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_partial_pay_atomic(
  p_school_id UUID,
  p_class_id  UUID,
  p_order_id  UUID,
  p_amount    INTEGER,
  p_actor_id  UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order    record;
  v_user     record;
  v_debt     INTEGER;
  v_new_cash INTEGER;
  v_applied  INTEGER;
  v_status   VARCHAR(20);
  v_tx_type  VARCHAR(20);
  v_now      TIMESTAMPTZ := now();
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'INVALID_AMOUNT';
  END IF;

  -- 讀取訂單關聯（不鎖）
  SELECT id, user_id, total_amount, treat_discount, wallet_paid, cash_paid
    INTO v_order
    FROM public.orders
   WHERE id = p_order_id AND school_id = p_school_id AND class_id = p_class_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  -- 鎖 users
  SELECT * INTO v_user
    FROM public.users
   WHERE id = v_order.user_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  -- 鎖定訂單並複核
  SELECT * INTO v_order
    FROM public.orders
   WHERE id = p_order_id
   FOR UPDATE;
  IF v_order.is_deleted THEN
    RAISE EXCEPTION 'ORDER_ALREADY_DELETED';
  END IF;

  v_debt := v_order.total_amount - v_order.treat_discount
            - v_order.wallet_paid - v_order.cash_paid;
  IF v_debt <= 0 THEN
    RAISE EXCEPTION 'ORDER_ALREADY_PAID';
  END IF;

  v_new_cash := v_order.cash_paid + p_amount;
  IF v_new_cash >= v_order.total_amount - v_order.treat_discount - v_order.wallet_paid THEN
    v_new_cash := v_order.total_amount - v_order.treat_discount - v_order.wallet_paid;
    v_status   := 'Paid';
    v_tx_type  := 'CashSettle';
  ELSE
    v_status  := 'PartiallyPaid';
    v_tx_type := 'PartialPay';
  END IF;
  v_applied := v_new_cash - v_order.cash_paid;

  UPDATE public.orders
     SET cash_paid = v_new_cash,
         payment_status = v_status,
         updated_at = v_now
   WHERE id = v_order.id;

  INSERT INTO public.transactions (
    school_id, class_id, user_id, actor_id, order_id, tx_type,
    amount_delta, cash_amount, balance_after, memo, created_at
  ) VALUES (
    p_school_id, p_class_id, v_order.user_id, p_actor_id, v_order.id, v_tx_type,
    0, v_applied, v_user.wallet_balance, '部分現金繳費', v_now
  );

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'cashPaid', v_new_cash,
    'paymentStatus', v_status
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- fn_manual_balance_atomic
--   班級管理者對指定成員進行正負額度手動調帳。
--   回傳 JSONB：{ walletBalance }
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_manual_balance_atomic(
  p_school_id UUID,
  p_class_id  UUID,
  p_user_id   UUID,
  p_delta     INTEGER,
  p_reason    VARCHAR,
  p_actor_id  UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user        record;
  v_new_balance INTEGER;
  v_now         TIMESTAMPTZ := now();
BEGIN
  IF p_delta = 0 THEN
    RAISE EXCEPTION 'INVALID_DELTA';
  END IF;

  SELECT * INTO v_user
    FROM public.users
   WHERE id = p_user_id AND class_id = p_class_id AND school_id = p_school_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  v_new_balance := v_user.wallet_balance + p_delta;

  UPDATE public.users
     SET wallet_balance = v_new_balance
   WHERE id = p_user_id;

  INSERT INTO public.transactions (
    school_id, class_id, user_id, actor_id, order_id, tx_type,
    amount_delta, cash_amount, balance_after, memo, created_at
  ) VALUES (
    p_school_id, p_class_id, p_user_id, p_actor_id, NULL, 'ManualAdjust',
    p_delta, 0, v_new_balance, p_reason, v_now
  );

  RETURN jsonb_build_object('walletBalance', v_new_balance);
END;
$$;
