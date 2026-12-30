CREATE TABLE public.workspace_snapshots (user_id uuid PRIMARY KEY, revision integer NOT NULL DEFAULT 0, payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT workspace_snapshot_size CHECK (octet_length(payload::text) <= 5000000));
GRANT SELECT, INSERT, UPDATE ON public.workspace_snapshots TO authenticated;
GRANT ALL ON public.workspace_snapshots TO service_role;
ALTER TABLE public.workspace_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own workspace" ON public.workspace_snapshots FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Insert own workspace" ON public.workspace_snapshots FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Update own workspace" ON public.workspace_snapshots FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE FUNCTION public.save_workspace_snapshot(p_payload jsonb, p_revision integer) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE saved integer;
BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
INSERT INTO public.workspace_snapshots(user_id, payload, revision) VALUES (auth.uid(), p_payload, 1) ON CONFLICT (user_id) DO UPDATE SET payload = EXCLUDED.payload, revision = workspace_snapshots.revision + 1, updated_at = now() WHERE workspace_snapshots.revision = p_revision RETURNING revision INTO saved;
IF saved IS NULL THEN RETURN -1; END IF;
RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_workspace_snapshot(jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_workspace_snapshot(jsonb, integer) TO authenticated;