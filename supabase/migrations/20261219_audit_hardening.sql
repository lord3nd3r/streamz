-- Streamz schema + RLS hardening.
-- Idempotent: safe to run on a fresh project or an existing boston database.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT CHECK (role IN ('dj', 'listener')),
  updated_at TIMESTAMPTZ,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  is_banned BOOLEAN NOT NULL DEFAULT false,
  last_seen TIMESTAMPTZ
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_idx
  ON public.profiles (lower(username))
  WHERE username IS NOT NULL;

-- ---------------------------------------------------------------------------
-- live_streams
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dj_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mount TEXT NOT NULL,
  is_live BOOLEAN NOT NULL DEFAULT false,
  listeners_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  genre TEXT NOT NULL DEFAULT 'Other',
  record_stream BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS genre TEXT NOT NULL DEFAULT 'Other';
ALTER TABLE public.live_streams ADD COLUMN IF NOT EXISTS record_stream BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS live_streams_mount_idx ON public.live_streams (mount);

-- ---------------------------------------------------------------------------
-- chat
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id UUID NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  username TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.chat_messages ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.chat_bans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id UUID NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  banned_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  banned_username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.chat_bans ADD COLUMN IF NOT EXISTS banned_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.chat_bans ADD COLUMN IF NOT EXISTS banned_username TEXT;

CREATE TABLE IF NOT EXISTS public.chat_mods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id UUID NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  mod_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  mod_username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.chat_mods ADD COLUMN IF NOT EXISTS mod_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE;
ALTER TABLE public.chat_mods ADD COLUMN IF NOT EXISTS mod_username TEXT;

UPDATE public.chat_bans b
SET banned_user_id = p.id
FROM public.profiles p
WHERE b.banned_user_id IS NULL
  AND b.banned_username IS NOT NULL
  AND lower(p.username) = lower(b.banned_username);

UPDATE public.chat_mods m
SET mod_user_id = p.id
FROM public.profiles p
WHERE m.mod_user_id IS NULL
  AND m.mod_username IS NOT NULL
  AND lower(p.username) = lower(m.mod_username);

CREATE UNIQUE INDEX IF NOT EXISTS chat_bans_stream_user_idx
  ON public.chat_bans (stream_id, banned_user_id)
  WHERE banned_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS chat_mods_stream_user_idx
  ON public.chat_mods (stream_id, mod_user_id)
  WHERE mod_user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- recordings + published mixes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recordings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dj_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  stream_id UUID REFERENCES public.live_streams(id) ON DELETE SET NULL,
  mount TEXT NOT NULL,
  filename TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.published_mixes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dj_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS published_mixes_filename_idx ON public.published_mixes (filename);

-- ---------------------------------------------------------------------------
-- profile bootstrap + privilege guard
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name, avatar_url, is_admin, is_banned)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'username',
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url',
    false,
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    NEW.is_admin := OLD.is_admin;
    NEW.is_banned := OLD.is_banned;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_privileges ON public.profiles;
CREATE TRIGGER protect_profile_privileges
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_privileges();

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT is_admin FROM public.profiles WHERE id = auth.uid()), false);
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_bans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_mods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.published_mixes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recordings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone"
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id AND is_admin = false AND is_banned = false);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Live streams are viewable by everyone" ON public.live_streams;
CREATE POLICY "Live streams are viewable by everyone"
  ON public.live_streams FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "DJs can create own streams" ON public.live_streams;
CREATE POLICY "DJs can create own streams"
  ON public.live_streams FOR INSERT
  WITH CHECK (auth.uid() = dj_id);

DROP POLICY IF EXISTS "DJs can update own streams" ON public.live_streams;
CREATE POLICY "DJs can update own streams"
  ON public.live_streams FOR UPDATE
  USING (auth.uid() = dj_id)
  WITH CHECK (auth.uid() = dj_id);

DROP POLICY IF EXISTS "DJs can delete own streams" ON public.live_streams;
CREATE POLICY "DJs can delete own streams"
  ON public.live_streams FOR DELETE
  USING (auth.uid() = dj_id);

DROP POLICY IF EXISTS "Chat messages are viewable by everyone" ON public.chat_messages;
CREATE POLICY "Chat messages are viewable by everyone"
  ON public.chat_messages FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Authenticated users insert own chat messages" ON public.chat_messages;
CREATE POLICY "Authenticated users insert own chat messages"
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own chat messages" ON public.chat_messages;
CREATE POLICY "Users delete own chat messages"
  ON public.chat_messages FOR DELETE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = chat_messages.stream_id AND s.dj_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.chat_mods m
      WHERE m.stream_id = chat_messages.stream_id AND m.mod_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Chat bans are viewable by everyone" ON public.chat_bans;
CREATE POLICY "Chat bans are viewable by everyone"
  ON public.chat_bans FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Stream owners manage chat bans" ON public.chat_bans;
CREATE POLICY "Stream owners manage chat bans"
  ON public.chat_bans FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = chat_bans.stream_id AND s.dj_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = chat_bans.stream_id AND s.dj_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Chat mods are viewable by everyone" ON public.chat_mods;
CREATE POLICY "Chat mods are viewable by everyone"
  ON public.chat_mods FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Stream owners manage chat mods" ON public.chat_mods;
CREATE POLICY "Stream owners manage chat mods"
  ON public.chat_mods FOR ALL
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = chat_mods.stream_id AND s.dj_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.live_streams s
      WHERE s.id = chat_mods.stream_id AND s.dj_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Published mixes are viewable by everyone" ON public.published_mixes;
CREATE POLICY "Published mixes are viewable by everyone"
  ON public.published_mixes FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "DJs publish own mixes" ON public.published_mixes;
CREATE POLICY "DJs publish own mixes"
  ON public.published_mixes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = dj_id);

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

-- ---------------------------------------------------------------------------
-- storage: covers
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('covers', 'covers', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Users can upload their own covers" ON storage.objects;
CREATE POLICY "Users can upload their own covers"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'covers'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Public can view covers" ON storage.objects;
CREATE POLICY "Public can view covers"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'covers');

DROP POLICY IF EXISTS "Users can update their own covers" ON storage.objects;
CREATE POLICY "Users can update their own covers"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'covers'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'covers'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "Users can delete their own covers" ON storage.objects;
CREATE POLICY "Users can delete their own covers"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'covers'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Realtime
ALTER TABLE public.chat_messages REPLICA IDENTITY FULL;
ALTER TABLE public.chat_bans REPLICA IDENTITY FULL;
ALTER TABLE public.chat_mods REPLICA IDENTITY FULL;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_bans;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_mods;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
