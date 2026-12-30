CREATE TABLE public.student_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  active_device_id TEXT,
  active_session_id TEXT,
  remaining_uses JSONB NOT NULL DEFAULT '{}'::jsonb,
  plan_type TEXT NOT NULL DEFAULT 'free' CHECK (plan_type IN ('free', 'monthly_pass')),
  plan_expires_at TIMESTAMPTZ,
  first_login_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.student_profiles TO authenticated;
GRANT ALL ON public.student_profiles TO service_role;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students can read their own access profile" ON public.student_profiles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.resources (
  user_id UUID NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  standard TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'ml')),
  content TEXT NOT NULL,
  storage_path TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.resources TO authenticated;
GRANT ALL ON public.resources TO service_role;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students can read their own resources" ON public.resources FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students can add their own resources" ON public.resources FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students can edit their own resources" ON public.resources FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students can delete their own resources" ON public.resources FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX resources_user_updated_idx ON public.resources (user_id, updated_at DESC);

CREATE TABLE public.saved_work_history (
  user_id UUID NOT NULL,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  feature_id TEXT NOT NULL,
  content TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'ml')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saved_work_history TO authenticated;
GRANT ALL ON public.saved_work_history TO service_role;
ALTER TABLE public.saved_work_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students can read their own work" ON public.saved_work_history FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Students can add their own work" ON public.saved_work_history FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students can edit their own work" ON public.saved_work_history FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Students can delete their own work" ON public.saved_work_history FOR DELETE TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX saved_work_user_updated_idx ON public.saved_work_history (user_id, updated_at DESC);
CREATE INDEX saved_work_user_completed_idx ON public.saved_work_history (user_id, completed_at DESC);

CREATE TABLE public.payment_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  razorpay_order_id TEXT UNIQUE,
  amount_paise INTEGER NOT NULL CHECK (amount_paise = 24900),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  plan_expires_at TIMESTAMPTZ,
  processed_event_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.payment_orders TO authenticated;
GRANT ALL ON public.payment_orders TO service_role;
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students can read their own payment orders" ON public.payment_orders FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX payment_orders_user_created_idx ON public.payment_orders (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.activate_student_session(p_device_id TEXT, p_session_id TEXT)
RETURNS public.student_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_profile public.student_profiles;
BEGIN
  IF auth.uid() IS NULL OR length(p_device_id) < 8 OR length(p_device_id) > 100 OR length(p_session_id) < 8 OR length(p_session_id) > 100 THEN
    RAISE EXCEPTION 'Invalid session activation';
  END IF;
  INSERT INTO public.student_profiles (user_id, active_device_id, active_session_id, remaining_uses)
  VALUES (auth.uid(), p_device_id, p_session_id, '{"resource-vault":2,"wpm-dictation":2,"blueprint-builder":2,"lesson-plan":2,"reflective-diary":2}'::jsonb)
  ON CONFLICT (user_id) DO UPDATE SET active_device_id = EXCLUDED.active_device_id, active_session_id = EXCLUDED.active_session_id, updated_at = now()
  RETURNING * INTO v_profile;
  RETURN v_profile;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_student_session(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_student_session(TEXT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.consume_tool_use(p_feature_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_profile public.student_profiles;
DECLARE v_remaining INTEGER;
BEGIN
  IF auth.uid() IS NULL OR p_feature_id NOT IN ('wpm-dictation','blueprint-builder','lesson-plan','reflective-diary') THEN
    RAISE EXCEPTION 'Invalid tool use';
  END IF;
  SELECT * INTO v_profile FROM public.student_profiles WHERE user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile is missing'; END IF;
  v_remaining := COALESCE((v_profile.remaining_uses ->> p_feature_id)::integer, 0);
  IF v_profile.plan_type = 'monthly_pass' AND v_profile.plan_expires_at > now() THEN
    RETURN jsonb_build_object('allowed', true, 'remainingUses', v_remaining, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
  END IF;
  IF v_remaining <= 0 THEN
    RETURN jsonb_build_object('allowed', false, 'remainingUses', 0, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
  END IF;
  v_remaining := v_remaining - 1;
  UPDATE public.student_profiles SET remaining_uses = jsonb_set(remaining_uses, ARRAY[p_feature_id], to_jsonb(v_remaining), false), updated_at = now() WHERE user_id = auth.uid();
  RETURN jsonb_build_object('allowed', true, 'remainingUses', v_remaining, 'planType', v_profile.plan_type, 'planExpiresAt', v_profile.plan_expires_at);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_tool_use(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_tool_use(TEXT) TO authenticated, service_role;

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
  SET plan_type = 'monthly_pass', plan_expires_at = greatest(now(), COALESCE(plan_expires_at, now())) + interval '30 days', updated_at = now()
  WHERE user_id = p_user_id
  RETURNING plan_expires_at INTO v_expires;
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile is missing'; END IF;
  UPDATE public.payment_orders SET plan_expires_at = v_expires WHERE id = p_order_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_verified_pass(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_verified_pass(UUID, UUID, TEXT) TO service_role;