ALTER TABLE public.student_profiles ADD COLUMN IF NOT EXISTS mobile text;
ALTER TABLE public.student_profiles ADD COLUMN IF NOT EXISTS tool_expiries jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.set_my_mobile(p_mobile text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_mobile !~ '^\+?[0-9]{10,13}$' THEN RAISE EXCEPTION 'Invalid mobile number'; END IF;
  UPDATE public.student_profiles SET mobile = p_mobile, updated_at = now() WHERE user_id = auth.uid();
END; $$;
REVOKE ALL ON FUNCTION public.set_my_mobile(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_mobile(text) TO authenticated, service_role;

CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.grant_owner_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF lower(NEW.email) = 'vasuperumal1008@gmail.com' AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.grant_owner_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_owner_admin AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.grant_owner_admin();
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin' FROM auth.users WHERE lower(email) = 'vasuperumal1008@gmail.com' AND email_confirmed_at IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN jsonb_build_object(
    'users', (SELECT count(*) FROM public.student_profiles),
    'newThisMonth', (SELECT count(*) FROM public.student_profiles WHERE first_login_at >= date_trunc('month', now())),
    'withMobile', (SELECT count(*) FROM public.student_profiles WHERE mobile IS NOT NULL),
    'activeSubscribers', (SELECT count(*) FROM public.student_profiles p WHERE EXISTS (
        SELECT 1 FROM jsonb_each_text(p.tool_expiries) e WHERE e.value::timestamptz > now())
        OR (p.plan_type = 'monthly_pass' AND p.plan_expires_at > now())),
    'earningsPaise', (SELECT COALESCE(sum(amount_paise), 0) FROM public.payment_orders WHERE status = 'paid'),
    'earningsThisMonthPaise', (SELECT COALESCE(sum(amount_paise), 0) FROM public.payment_orders WHERE status = 'paid' AND updated_at >= date_trunc('month', now())),
    'paidOrders', (SELECT count(*) FROM public.payment_orders WHERE status = 'paid')
  );
END; $$;
REVOKE ALL ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.grant_tool_subscriptions(p_user_id uuid, p_feature_ids text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id text; v_expiries jsonb;
BEGIN
  SELECT tool_expiries INTO v_expiries FROM public.student_profiles WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile is missing'; END IF;
  FOREACH v_id IN ARRAY p_feature_ids LOOP
    v_expiries := jsonb_set(v_expiries, ARRAY[v_id], to_jsonb(now() + interval '20 days'), true);
  END LOOP;
  UPDATE public.student_profiles SET tool_expiries = v_expiries, updated_at = now() WHERE user_id = p_user_id;
  RETURN v_expiries;
END; $$;
REVOKE ALL ON FUNCTION public.grant_tool_subscriptions(uuid, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_tool_subscriptions(uuid, text[]) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_tool_use(p_feature_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  IF (v_tool_expiry IS NOT NULL AND v_tool_expiry > now()) OR (v_profile.plan_type = 'monthly_pass' AND v_profile.plan_expires_at > now()) THEN
    RETURN jsonb_build_object('allowed', true, 'remainingUses', v_remaining, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
  END IF;
  IF v_remaining <= 0 THEN
    RETURN jsonb_build_object('allowed', false, 'remainingUses', 0, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
  END IF;
  v_remaining := v_remaining - 1;
  UPDATE public.student_profiles SET remaining_uses = jsonb_set(remaining_uses, ARRAY[p_feature_id], to_jsonb(v_remaining), true), updated_at = now() WHERE user_id = auth.uid();
  RETURN jsonb_build_object('allowed', true, 'remainingUses', v_remaining, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
END; $$;
REVOKE ALL ON FUNCTION public.consume_tool_use(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_tool_use(TEXT) TO authenticated, service_role;