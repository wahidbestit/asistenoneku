CREATE TABLE public.media_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  gateway_id text NOT NULL,
  kind text NOT NULL DEFAULT 'video',
  prompt text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'queued',
  storage_path text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.media_jobs TO authenticated;
GRANT ALL ON public.media_jobs TO service_role;
ALTER TABLE public.media_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own media jobs select" ON public.media_jobs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own media jobs insert" ON public.media_jobs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own media jobs update" ON public.media_jobs FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Chat media read own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Chat media insert own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Chat media update own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Chat media delete own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'chat-media' AND (storage.foldername(name))[1] = auth.uid()::text);