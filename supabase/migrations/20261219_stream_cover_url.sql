-- Per-channel cover art. Null/empty values fall back to the DJ profile avatar in the UI.
ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS cover_url text;
