-- ============================================================================
-- 0004_rpc_order_atomic.sql
-- 原子下單 / 改單（fn_place_order_atomic）與原子退單（fn_refund_order_atomic）
--
-- 統一鎖序（Deadlock Prevention）：classes -> sessions -> users -> orders
-- 所有函式皆為 SECURITY DEFINER，並核對 (school_id, class_id) 一致性。
-- ============================================================================

-- ----------------------------------------------------------------------------
-- fn_place_order_atomic
--   下單（p_order_id IS NULL）或改單（p_order_id 給定，先退補差額再更新）。
--   回傳 JSONB：{ orderId, totalAmount, treatDiscount, walletPaid, cashPaid,
--                  paymentStatus, walletBalance }
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_place_order_atomic(
  p_school_id  UUID,
  p_class_id   UUID,
  p_session_id UUID,
  p_user_id    UUID,
  p_items      JSONB,
  p_note       VARCHAR DEFAULT '',
  p_use_wallet BOOLEAN DEFAULT true,
  p_order_id   UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class          record;
  v_session        record;
  v_user           record;
  v_order          record;
  v_total          INTEGER;
  v_treat_discount INTEGER := 0;
  v_payable        INTEGER;
  v_wallet_paid    INTEGER := 0;
  v_cash_paid      INTEGER := 0;
  v_payment_status VARCHAR(20);
  v_wallet_after   INTEGER;
  v_order_id       UUID;
  v_now            TIMESTAMPTZ := now();
  v_old_wallet     INTEGER := 0;
  v_old_treat      INTEGER := 0;
BEGIN
  -- 1) 鎖 classes（同時驗證租戶一致性）
  SELECT * INTO v_class
    FROM public.classes
   WHERE id = p_class_id AND school_id = p_school_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CLASS_NOT_FOUND';
  END IF;

  -- 2) 鎖 sessions
  SELECT * INTO v_session
    FROM public.sessions
   WHERE id = p_session_id AND class_id = p_class_id AND school_id = p_school_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  -- 3) 鎖 users
  SELECT * INTO v_user
    FROM public.users
   WHERE id = p_user_id AND class_id = p_class_id AND school_id = p_school_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  -- 場次狀態與截止時間檢核
  IF v_session.is_open = false THEN
    RAISE EXCEPTION 'SESSION_NOT_OPEN';
  END IF;
  IF v_now > v_session.cutoff_time THEN
    RAISE EXCEPTION 'SESSION_CUTOFF_PASSED';
  END IF;

  -- 改單：先鎖既有訂單並退還舊有財務影響
  IF p_order_id IS NOT NULL THEN
    SELECT * INTO v_order
      FROM public.orders
     WHERE id = p_order_id
       AND school_id = p_school_id
       AND class_id = p_class_id
       AND user_id = p_user_id
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'ORDER_NOT_FOUND';
    END IF;
    IF v_order.is_deleted THEN
      RAISE EXCEPTION 'ORDER_ALREADY_DELETED';
    END IF;

    v_old_wallet := v_order.wallet_paid;
    v_old_treat  := v_order.treat_discount;

    -- 退還舊訂單儲值金與請客額度
    IF v_old_wallet > 0 THEN
      UPDATE public.users
         SET wallet_balance = wallet_balance + v_old_wallet
       WHERE id = v_user.id;
      v_user.wallet_balance := v_user.wallet_balance + v_old_wallet;
    END IF;
    IF v_old_treat > 0 THEN
      UPDATE public.sessions
         SET treat_used = GREATEST(0, treat_used - v_old_treat)
       WHERE id = v_session.id;
      v_session.treat_used := GREATEST(0, v_session.treat_used - v_old_treat);
    END IF;
  END IF;

  -- 4) 計算新訂單總金額（items 為 [{menuItemId, itemName, qty, unitPrice, selectedOptions, subtotal}]）
  SELECT COALESCE(SUM((e.value->>'subtotal')::INTEGER), 0)
    INTO v_total
    FROM jsonb_array_elements(p_items) AS e;

  -- 5) 請客折抵
  v_treat_discount := 0;
  IF v_session.is_treat AND v_session.treat_cap > v_session.treat_used THEN
    v_treat_discount := LEAST(v_total, v_session.treat_cap - v_session.treat_used);
    UPDATE public.sessions
       SET treat_used = treat_used + v_treat_discount
     WHERE id = v_session.id;
  END IF;

  v_payable := v_total - v_treat_discount;

  -- 6) 錢包扣款
  v_wallet_paid := 0;
  IF p_use_wallet AND v_payable > 0 THEN
    v_wallet_paid := LEAST(v_payable, v_user.wallet_balance);
    IF v_wallet_paid < v_payable AND v_class.pure_balance_mode THEN
      RAISE EXCEPTION 'INSUFFICIENT_BALANCE';
    END IF;
    IF v_wallet_paid > 0 THEN
      UPDATE public.users
         SET wallet_balance = wallet_balance - v_wallet_paid
       WHERE id = v_user.id;
    END IF;
  END IF;

  -- 7) 付款狀態判定
  IF v_treat_discount >= v_total THEN
    v_payment_status := 'TreatFree';
  ELSIF v_wallet_paid >= v_payable THEN
    v_payment_status := 'Paid';
  ELSIF v_wallet_paid > 0 THEN
    v_payment_status := 'PartiallyPaid';
  ELSE
    v_payment_status := 'UnpaidCash';
  END IF;

  -- 8) 寫入 / 更新 orders
  IF p_order_id IS NULL THEN
    INSERT INTO public.orders (
      school_id, class_id, session_id, user_id, items, note,
      total_amount, treat_discount, wallet_paid, cash_paid, payment_status,
      is_picked_up, is_deleted, created_at, updated_at
    ) VALUES (
      p_school_id, p_class_id, p_session_id, p_user_id, p_items, p_note,
      v_total, v_treat_discount, v_wallet_paid, v_cash_paid, v_payment_status,
      false, false, v_now, v_now
    ) RETURNING id INTO v_order_id;
  ELSE
    v_order_id := p_order_id;
    UPDATE public.orders
       SET items = p_items,
           note = p_note,
           total_amount = v_total,
           treat_discount = v_treat_discount,
           wallet_paid = v_wallet_paid,
           cash_paid = v_cash_paid,
           payment_status = v_payment_status,
           updated_at = v_now
     WHERE id = v_order_id;
  END IF;

  -- 9) 寫入金流流水
  SELECT wallet_balance INTO v_wallet_after
    FROM public.users WHERE id = v_user.id;

  -- 改單時記錄舊訂單退還（Refund）
  IF p_order_id IS NOT NULL AND v_old_wallet > 0 THEN
    INSERT INTO public.transactions (
      school_id, class_id, user_id, actor_id, order_id, tx_type,
      amount_delta, cash_amount, balance_after, memo, created_at
    ) VALUES (
      p_school_id, p_class_id, p_user_id, p_user_id, v_order_id, 'Refund',
      v_old_wallet, 0, v_wallet_after, '改單退還舊儲值金', v_now
    );
  END IF;

  -- 本次錢包扣款（WalletPay）
  IF v_wallet_paid > 0 THEN
    INSERT INTO public.transactions (
      school_id, class_id, user_id, actor_id, order_id, tx_type,
      amount_delta, cash_amount, balance_after, memo, created_at
    ) VALUES (
      p_school_id, p_class_id, p_user_id, p_user_id, v_order_id, 'WalletPay',
      -v_wallet_paid, 0, v_wallet_after, '訂單扣款', v_now
    );
  END IF;

  -- 請客折抵（TreatOffset）
  IF v_treat_discount > 0 THEN
    INSERT INTO public.transactions (
      school_id, class_id, user_id, actor_id, order_id, tx_type,
      amount_delta, cash_amount, balance_after, memo, created_at
    ) VALUES (
      p_school_id, p_class_id, p_user_id, p_user_id, v_order_id, 'TreatOffset',
      0, 0, v_wallet_after, '請客折抵', v_now
    );
  END IF;

  RETURN jsonb_build_object(
    'orderId', v_order_id,
    'totalAmount', v_total,
    'treatDiscount', v_treat_discount,
    'walletPaid', v_wallet_paid,
    'cashPaid', v_cash_paid,
    'paymentStatus', v_payment_status,
    'walletBalance', v_wallet_after
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- fn_refund_order_atomic
--   退單：退回儲值金與請客額度，軟刪除訂單（is_deleted = true），寫入 Refund 流水。
--   回傳 JSONB：{ orderId, refundedWallet, refundedTreat, walletBalance }
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_refund_order_atomic(
  p_school_id UUID,
  p_class_id  UUID,
  p_order_id  UUID,
  p_actor_id  UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order          record;
  v_session        record;
  v_user           record;
  v_wallet_after   INTEGER;
  v_now            TIMESTAMPTZ := now();
  v_refunded_wallet INTEGER := 0;
  v_refunded_treat  INTEGER := 0;
BEGIN
  -- 先讀取訂單關聯（不鎖），以取得 session_id / user_id
  SELECT id, session_id, user_id, wallet_paid, treat_discount
    INTO v_order
    FROM public.orders
   WHERE id = p_order_id AND school_id = p_school_id AND class_id = p_class_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND';
  END IF;

  -- 統一鎖序：sessions -> users -> orders
  SELECT * INTO v_session
    FROM public.sessions
   WHERE id = v_order.session_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  SELECT * INTO v_user
    FROM public.users
   WHERE id = v_order.user_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  -- 重新鎖定訂單並複核（避免併發重複退單）
  SELECT * INTO v_order
    FROM public.orders
   WHERE id = p_order_id
   FOR UPDATE;
  IF v_order.is_deleted THEN
    RAISE EXCEPTION 'ORDER_ALREADY_DELETED';
  END IF;

  v_refunded_wallet := v_order.wallet_paid;
  v_refunded_treat  := v_order.treat_discount;

  -- 退回儲值金
  IF v_refunded_wallet > 0 THEN
    UPDATE public.users
       SET wallet_balance = wallet_balance + v_refunded_wallet
     WHERE id = v_order.user_id;
  END IF;

  -- 退回請客額度
  IF v_refunded_treat > 0 THEN
    UPDATE public.sessions
       SET treat_used = GREATEST(0, treat_used - v_refunded_treat)
     WHERE id = v_order.session_id;
  END IF;

  -- 軟刪除訂單
  UPDATE public.orders
     SET is_deleted = true,
         updated_at = v_now
   WHERE id = v_order.id;

  -- 寫入 Refund 流水
  SELECT wallet_balance INTO v_wallet_after
    FROM public.users WHERE id = v_order.user_id;

  INSERT INTO public.transactions (
    school_id, class_id, user_id, actor_id, order_id, tx_type,
    amount_delta, cash_amount, balance_after, memo, created_at
  ) VALUES (
    p_school_id, p_class_id, v_order.user_id, p_actor_id, v_order.id, 'Refund',
    v_refunded_wallet, 0, v_wallet_after, '退單退還儲值金', v_now
  );

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'refundedWallet', v_refunded_wallet,
    'refundedTreat', v_refunded_treat,
    'walletBalance', v_wallet_after
  );
END;
$$;
