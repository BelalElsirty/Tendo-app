-- Local-only stand-in for the Supabase auth schema and roles so migrations can run on plain Postgres.
create schema auth;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role anon;
create role authenticated;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- Supabase gives the API roles their privileges through default privileges, granted when each
-- object is created. Mirroring that (rather than granting everything after the migrations) means a
-- migration's REVOKE stays in force here exactly as it does on a real project.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
