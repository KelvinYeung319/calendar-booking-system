-- ============================================================
-- 預約日曆系統 — Supabase SQL（在 SQL Editor 整段執行）
-- ============================================================

-- 角色列舉（對應 TypeScript: 'admin' | 'customer'）
CREATE TYPE public.user_role AS ENUM ('admin', 'customer');

-- ------------------------------------------------------------
-- profiles：與 auth.users 一對一
-- ------------------------------------------------------------
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  phone TEXT,
  email TEXT,
  role public.user_role NOT NULL DEFAULT 'customer'
);

COMMENT ON TABLE public.profiles IS '使用者公開資料；id 等於 auth.users.id';

-- ------------------------------------------------------------
-- bookings
-- ------------------------------------------------------------
CREATE TABLE public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  date DATE NOT NULL,
  timeslot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX bookings_user_id_idx ON public.bookings (user_id);
CREATE INDEX bookings_date_idx ON public.bookings (date);

-- ------------------------------------------------------------
-- 管理員判斷（SECURITY DEFINER，避免 RLS 讀 profiles 時遞迴）
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'::public.user_role
  );
$$;

-- ------------------------------------------------------------
-- RLS：profiles
-- ------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 登入者可讀自己的 profile（含判斷 is_admin 所需）
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = auth.uid());

-- 註冊後建立自己那一列（常見：trigger 或 client insert）
CREATE POLICY profiles_insert_own
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

-- 一般使用者只能改自己的資料；若需禁止竄改 role，可再加 trigger 限制
CREATE POLICY profiles_update_own
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ------------------------------------------------------------
-- RLS：bookings
-- 規則：
-- - 已登入者皆可讀取所有預約列
-- - 新增/修改：本人（user_id = auth.uid()）或管理員
-- - 管理員可讀寫全部（已涵蓋在 SELECT / INSERT / UPDATE / DELETE）
-- ------------------------------------------------------------
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY bookings_select_authenticated
  ON public.bookings
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY bookings_insert_owner_or_admin
  ON public.bookings
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY bookings_update_owner_or_admin
  ON public.bookings
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY bookings_delete_owner_or_admin
  ON public.bookings
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- ------------------------------------------------------------
-- 選用：新用戶註冊時自動建立 profile（需啟用 Supabase Auth）
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role)
  VALUES (
    NEW.id,
    NEW.email,
    'customer'::public.user_role
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE PROCEDURE public.handle_new_user();
