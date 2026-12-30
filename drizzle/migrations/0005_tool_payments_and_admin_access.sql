ALTER TABLE public.payment_orders ADD COLUMN IF NOT EXISTS feature_ids text[] NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_razorpay_order_id_key ON public.payment_orders (razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_orders_user_id_idx ON public.payment_orders (user_id);

CREATE OR REPLACE FUNCTION public.confirm_tool_order(p_order_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_user uuid; v_ids text[];
BEGIN
  UPDATE public.payment_orders
  SET status = 'paid', plan_expires_at = now() + interval '20 days', updated_at = now()
  WHERE id = p_order_id AND status = 'pending'
  RETURNING user_id, feature_ids INTO v_user, v_ids;
  IF NOT FOUND THEN RETURN false; END IF;
  IF COALESCE(array_length(v_ids, 1), 0) > 0 THEN
    PERFORM public.grant_tool_subscriptions(v_user, v_ids);
  END IF;
  RETURN true;
END; $$;
REVOKE EXECUTE ON FUNCTION public.confirm_tool_order(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_tool_order(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.grant_owner_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF lower(NEW.email) IN ('vasuperumal1008@gmail.com', 'vasuperumal1202@gmail.com') AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'admin'::public.app_role FROM auth.users u
WHERE lower(u.email) IN ('vasuperumal1008@gmail.com', 'vasuperumal1202@gmail.com') AND u.email_confirmed_at IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.consume_tool_use(p_feature_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v_profile public.student_profiles;
DECLARE v_remaining INTEGER;
DECLARE v_tool_expiry TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL OR p_feature_id NOT IN ('wpm-dictation','blueprint-builder','lesson-plan','reflective-diary','presentation-studio') THEN
    RAISE EXCEPTION 'Invalid tool use';
  END IF;
  SELECT * INTO v_profile FROM public.student_profiles WHERE user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile is missing'; END IF;
  v_remaining := COALESCE((v_profile.remaining_uses ->> p_feature_id)::integer, 0);
  v_tool_expiry := (v_profile.tool_expiries ->> p_feature_id)::timestamptz;
  IF public.has_role(auth.uid(), 'admin') OR (v_tool_expiry IS NOT NULL AND v_tool_expiry > now()) OR (v_profile.plan_type = 'monthly_pass' AND v_profile.plan_expires_at > now()) THEN
    RETURN jsonb_build_object('allowed', true, 'remainingUses', v_remaining, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
  END IF;
  IF v_remaining <= 0 THEN
    RETURN jsonb_build_object('allowed', false, 'remainingUses', 0, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
  END IF;
  v_remaining := v_remaining - 1;
  UPDATE public.student_profiles SET remaining_uses = jsonb_set(remaining_uses, ARRAY[p_feature_id], to_jsonb(v_remaining), true), updated_at = now() WHERE user_id = auth.uid();
  RETURN jsonb_build_object('allowed', true, 'remainingUses', v_remaining, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
END; $$;