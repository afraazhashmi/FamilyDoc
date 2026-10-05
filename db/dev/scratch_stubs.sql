-- LOCAL VERIFICATION ONLY. Never run this on Supabase: it fakes tables that
-- Supabase already provides (auth.users, patients, documents).
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key default gen_random_uuid());
create or replace function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table if not exists patients(id uuid primary key default gen_random_uuid());
create table if not exists documents(id uuid primary key default gen_random_uuid());
