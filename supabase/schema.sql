-- KINKY BOOTS 공유 허브 — Supabase SQL Editor에 통째로 붙여넣고 Run 하세요.

-- 1) 모든 내용(일정·악보·영상·캐스팅 등)을 담는 테이블 — 파일 자체는 구글 드라이브에 두고 링크만 저장해요
create table if not exists public.items (
  id          uuid primary key default gen_random_uuid(),
  section     text not null,             -- schedule, score, videos, numbers, cast, shows, info, settings, private
  data        jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.items enable row level security;

-- 보기: 누구나 (단, 'private' 항목은 잠금 해제한 팀원만)
drop policy if exists "items read" on public.items;
create policy "items read" on public.items for select
  using (section <> 'private' or auth.role() = 'authenticated');

-- 추가·편집·삭제: 팀 비밀번호로 로그인한 사람만
drop policy if exists "items insert" on public.items;
drop policy if exists "items update" on public.items;
drop policy if exists "items delete" on public.items;
create policy "items insert" on public.items for insert to authenticated with check (true);
create policy "items update" on public.items for update to authenticated using (true) with check (true);
create policy "items delete" on public.items for delete to authenticated using (true);

-- 다른 사람이 수정하면 화면이 바로 갱신되도록
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;

-- 2) 시작 데이터는 seed.sql에 있어요 (노션 내용).
