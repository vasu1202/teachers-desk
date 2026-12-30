CREATE OR REPLACE FUNCTION public.activate_verified_pass(p_order_id UUID, p_user_id UUID, p_event_id TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_expires TIMESTAMPTZ;
BEGIN
  UPDATE public.payment_orders
  SET status = 'paid', processed_event_ids = array_append(processed_event_ids, COALESCE(NULLIF(p_event_id, ''), 'checkout-confirmation')), updated_at = now()
  WHERE id = p_order_id AND user_id = p_user_id AND status = 'pending' AND amount_paise = 24900
    AND NOT COALESCE(NULLIF(p_event_id, ''), 'checkout-confirmation') = ANY(processed_event_ids);
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.student_profiles
  SET plan_type = 'monthly_pass', plan_expires_at = now() + interval '1 month', updated_at = now()
  WHERE user_id = p_user_id
  RETURNING plan_expires_at INTO v_expires;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile is missing'; END IF;
  UPDATE public.payment_orders SET plan_expires_at = v_expires WHERE id = p_order_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_verified_pass(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_verified_pass(UUID, UUID, TEXT) TO service_role;