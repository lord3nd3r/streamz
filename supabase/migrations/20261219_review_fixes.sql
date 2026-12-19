-- Streamz review fixes: recording ownership, broadcast permission, chat RLS.
-- Idempotent: safe to run on a fresh project or an existing production database.

-- ---------------------------------------------------------------------------
-- live_streams: persistent broadcast permission + recording status
-- ---------------------------------------------------------------------------
ALTER TABLE public.live_streams
  ADD COLUMN IF NOT EXISTS broadcast_enabled BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.live_streams
  ADD COLUMN IF NOT EXISTS recording_status TEXT NOT NULL DEFAULT 'idle';

DO $$
BEGIN
  ALTER TABLE public.live_streams
    ADD CONSTRAINT live_streams_recording_status_check
    CHECK (recording_status IN ('idle', 'recording', 'stopping'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Existing stations keep broadcasting. The sync worker remains the owner of is_live.
UPDATE public.live_streams
SET broadcast_enabled = true
WHERE broadcast_enabled IS DISTINCT FROM true
  AND broadcast_enabled IS NULL;

-- ---------------------------------------------------------------------------
-- recordings: completion metadata
-- ---------------------------------------------------------------------------
ALTER TABLE public.recordings
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'complete';

ALTER TABLE public.recordings
  ADD COLUMN IF NOT EXISTS byte_size BIGINT;

ALTER TABLE public.recordings
  ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ;

DO $$
BEGIN
  ALTER TABLE public.recordings
    ADD CONSTRAINT recordings_status_check
    CHECK (status IN ('recording', 'complete', 'failed'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

UPDATE public.recordings
SET status = 'complete'
WHERE status IS NULL OR status = '';

UPDATE public.recordings
SET finalized_at = created_at
WHERE finalized_at IS NULL AND status = 'complete';

-- ---------------------------------------------------------------------------
-- published_mixes: immutable recording ownership
-- ---------------------------------------------------------------------------
ALTER TABLE public.published_mixes
  ADD COLUMN IF NOT EXISTS recording_id UUID;

-- Reconcile unambiguous filename matches. Ambiguous or unmatched files stay
-- unpublished-by-id so an operator can review them; they are not deleted.
UPDATE public.published_mixes pm
SET recording_id = r.id
FROM public.recordings r
WHERE pm.recording_id IS NULL
  AND pm.filename = r.filename
  AND (
    SELECT COUNT(*) FROM public.recordings r2 WHERE r2.filename = pm.filename
  ) = 1
  AND r.dj_id = pm.dj_id;

DO $$
BEGIN
  ALTER TABLE public.published_mixes
    ADD CONSTRAINT published_mixes_recording_id_fkey
    FOREIGN KEY (recording_id) REFERENCES public.recordings(id) ON DELETE RESTRICT;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS published_mixes_recording_id_idx
  ON public.published_mixes (recording_id)
  WHERE recording_id IS NOT NULL;

-- Keep filename in sync with the referenced recording when the id is present.
CREATE OR REPLACE FUNCTION public.sync_published_mix_filename()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.recordings%ROWTYPE;
BEGIN
  IF NEW.recording_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO rec FROM public.recordings WHERE id = NEW.recording_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'recording % does not exist', NEW.recording_id;
  END IF;
  IF rec.dj_id IS DISTINCT FROM NEW.dj_id THEN
    RAISE EXCEPTION 'published mix publisher must own the recording';
  END IF;
  IF rec.status IS DISTINCT FROM 'complete' THEN
    RAISE EXCEPTION 'only finalized recordings can be published';
  END IF;

  NEW.filename := rec.filename;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS sync_published_mix_filename ON public.published_mixes;
CREATE TRIGGER sync_published_mix_filename
  BEFORE INSERT OR UPDATE OF recording_id, dj_id, filename
  ON public.published_mixes
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_published_mix_filename();

-- ---------------------------------------------------------------------------
-- RLS: publish / unpublish ownership
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "DJs publish own mixes" ON public.published_mixes;
CREATE POLICY "DJs publish own mixes"
  ON public.published_mixes FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = dj_id
    AND recording_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.recordings r
      WHERE r.id = recording_id
        AND r.dj_id = auth.uid()
        AND r.status = 'complete'
    )
  );

DROP POLICY IF EXISTS "DJs delete own mixes" ON public.published_mixes;
CREATE POLICY "DJs delete own mixes"
  ON public.published_mixes FOR DELETE
  TO authenticated
  USING (auth.uid() = dj_id OR public.is_admin());

DROP POLICY IF EXISTS "DJs read own recordings" ON public.recordings;
CREATE POLICY "DJs read own recordings"
  ON public.recordings FOR SELECT
  TO authenticated
  USING (auth.uid() = dj_id OR public.is_admin());

DROP POLICY IF EXISTS "Public can read published recording rows" ON public.recordings;
CREATE POLICY "Public can read published recording rows"
  ON public.recordings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.published_mixes pm
      WHERE pm.recording_id = recordings.id
    )
  );

-- ---------------------------------------------------------------------------
-- RLS: chat insert must match identity and bans
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users insert own chat messages" ON public.chat_messages;
CREATE POLICY "Authenticated users insert own chat messages"
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND NOT COALESCE((SELECT is_banned FROM public.profiles WHERE id = auth.uid()), false)
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_bans b
      WHERE b.stream_id = chat_messages.stream_id
        AND b.banned_user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = chat_messages.stream_id
    )
    AND (
      username = (SELECT p.username FROM public.profiles p WHERE p.id = auth.uid())
      OR (
        (SELECT p.username FROM public.profiles p WHERE p.id = auth.uid()) IS NULL
        AND username IS NOT NULL
      )
    )
  );
