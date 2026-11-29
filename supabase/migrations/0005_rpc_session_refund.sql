-- ============================================================================
-- 0005_rpc_session_refund.sql
-- 場次刪除退費（fn_delete_session_and_refund_atomic）
--
-- 統一鎖序：sessions -> users -> orders
-- 刪除場次時批次退還該場次所有未刪除訂單之儲值金與請客額度，並安全刪除場次。
--
-- 稽核設計：金流軌跡由不可變的 transactions 帳本保留（其 order_id 為
-- ON DELETE SET NULL），故本函式於退款後實體刪除訂單與場次，以符合
-- orders.session_id 之 ON DELETE RESTRICT 約束。
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_delete_session_and_refund_atomic(
  p_school_id  UUID,
  p_class_id   UUID,
  p_session_id UUID,
  p_actor_id   UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session      record;
  v_order        record;
  v_user         record;
  v_balance      INTEGER;
  v_treat_total  INTEGER := 0;
  v_wallet_total INTEGER := 0;
  v_count        INTEGER := 0;
  v_now          TIMESTAMPTZ := now();
BEGIN
  -- 1) 鎖 sessions
  SELECT * INTO v_session
    FROM public.sessions
   WHERE id = p_session_id AND school_id = p_school_id AND class_id = p_class_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  -- 2) 依 id 排序鎖定所有受影響的 users（避免死鎖）
  FOR v_user IN
    SELECT u.*
      FROM public.users u
     WHERE u.id IN (
             SELECT o.user_id
               FROM public.orders o
              WHERE o.session_id = p_session_id AND o.is_deleted = false
           )
     ORDER BY u.id
     FOR UPDATE
  LOOP
    NULL; -- 僅建立鎖定
  END LOOP;

  -- 3) 依 id 排序鎖定並退還每筆未刪除訂單
  FOR v_order IN
    SELECT *
      FROM public.orders
     WHERE session_id = p_session_id AND is_deleted = false
     ORDER BY id
     FOR UPDATE
  LOOP
    -- 退回儲值金
    IF v_order.wallet_paid > 0 THEN
      UPDATE public.users
         SET wallet_balance = wallet_balance + v_order.wallet_paid
       WHERE id = v_order.user_id;

      SELECT wallet_balance INTO v_balance
        FROM public.users WHERE id = v_order.user_id;

      INSERT INTO public.transactions (
        school_id, class_id, user_id, actor_id, order_id, tx_type,
        amount_delta, cash_amount, balance_after, memo, created_at
      ) VALUES (
        p_school_id, p_class_id, v_order.user_id, p_actor_id, v_order.id, 'Refund',
        v_order.wallet_paid, 0, v_balance, '場次刪除退還儲值金', v_now
      );

      v_wallet_total := v_wallet_total + v_order.wallet_paid;
    END IF;

    v_treat_total := v_treat_total + v_order.treat_discount;
    v_count := v_count + 1;

    -- 實體刪除訂單（稽核軌跡保留於 transactions）
    DELETE FROM public.orders WHERE id = v_order.id;
  END LOOP;

  -- 4) 退回場次請客額度
  IF v_treat_total > 0 THEN
    UPDATE public.sessions
       SET treat_used = GREATEST(0, treat_used - v_treat_total)
     WHERE id = p_session_id;
  END IF;

  -- 5) 刪除場次
  DELETE FROM public.sessions WHERE id = p_session_id;

  RETURN jsonb_build_object(
    'sessionId', p_session_id,
    'refundedOrders', v_count,
    'refundedWallet', v_wallet_total,
    'refundedTreat', v_treat_total
  );
END;
$$;
