ALTER TABLE public.resources DROP CONSTRAINT IF EXISTS resources_language_check;
ALTER TABLE public.resources ADD CONSTRAINT resources_language_check CHECK (language IN ('en','ml','ta','te','hi','kn'));
ALTER TABLE public.saved_work_history DROP CONSTRAINT IF EXISTS saved_work_history_language_check;
ALTER TABLE public.saved_work_history ADD CONSTRAINT saved_work_history_language_check CHECK (language IN ('en','ml','ta','te','hi','kn'));
ALTER TABLE public.resources ADD COLUMN IF NOT EXISTS external_url text;
ALTER TABLE public.resources ADD CONSTRAINT resources_external_url_check CHECK (external_url IS NULL OR external_url ~ '^https://');