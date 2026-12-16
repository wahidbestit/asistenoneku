ALTER TABLE public.assistant_settings ADD COLUMN IF NOT EXISTS chat_model text NOT NULL DEFAULT 'auto';
ALTER TABLE public.assistant_settings ADD COLUMN IF NOT EXISTS video_model text NOT NULL DEFAULT 'auto';

CREATE TABLE public.usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('pesan','gambar','video','telepon')),
  credits integer NOT NULL CHECK (credits > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX usage_events_user_created_idx ON public.usage_events (user_id, created_at DESC);

GRANT SELECT ON public.usage_events TO authenticated;
GRANT ALL ON public.usage_events TO service_role;

ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own usage" ON public.usage_events
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.consume_credits(_kind text, _cost integer, _daily_limit integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  day_start timestamptz;
  used integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF _kind NOT IN ('pesan','gambar','video','telepon') OR _cost IS NULL OR _cost <= 0 OR _cost > 1000 OR _daily_limit IS NULL OR _daily_limit <= 0 THEN
    RAISE EXCEPTION 'invalid usage request';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  day_start := date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  SELECT COALESCE(SUM(credits), 0) INTO used FROM public.usage_events WHERE user_id = uid AND created_at >= day_start;
  IF used + _cost > _daily_limit THEN
    RETURN jsonb_build_object('ok', false, 'used', used);
  END IF;
  INSERT INTO public.usage_events (user_id, kind, credits) VALUES (uid, _kind, _cost);
  RETURN jsonb_build_object('ok', true, 'used', used + _cost);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_credits(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_credits(text, integer, integer) TO authenticated;