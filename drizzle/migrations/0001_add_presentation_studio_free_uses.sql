UPDATE public.student_profiles
SET remaining_uses = jsonb_set(remaining_uses, '{presentation-studio}', '2'::jsonb, false), updated_at = now()
WHERE remaining_uses -> 'presentation-studio' IS NULL;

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
  VALUES (auth.uid(), p_device_id, p_session_id, '{"resource-vault":2,"wpm-dictation":2,"blueprint-builder":2,"lesson-plan":2,"reflective-diary":2,"presentation-studio":2}'::jsonb)
  ON CONFLICT (user_id) DO UPDATE SET active_device_id = EXCLUDED.active_device_id, active_session_id = EXCLUDED.active_session_id, remaining_uses = CASE WHEN public.student_profiles.remaining_uses -> 'presentation-studio' IS NULL THEN jsonb_set(public.student_profiles.remaining_uses, '{presentation-studio}', '2'::jsonb, false) ELSE public.student_profiles.remaining_uses END, updated_at = now()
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
  IF auth.uid() IS NULL OR p_feature_id NOT IN ('wpm-dictation','blueprint-builder','lesson-plan','reflective-diary','presentation-studio') THEN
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