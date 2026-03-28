-- 未登入（anon）也能讀取預約日曆（在已執行過主 schema 後追加執行）

-- 讓 anon 角色能對資料表做 SELECT（若專案已開過可略過，重跑也不會壞）
GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT ON public.bookings TO anon;

-- 允許匿名讀取所有預約列（與 authenticated 的 SELECT policy 並存）
CREATE POLICY bookings_select_anon
  ON public.bookings
  FOR SELECT
  TO anon
  USING (true);
