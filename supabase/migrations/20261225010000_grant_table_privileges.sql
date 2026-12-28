-- =========================================================================
-- Grant PostgREST schema, table, and sequence privileges for anon and
-- authenticated roles (RLS still enforces all row-level access rules).
-- =========================================================================

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- Public login page needs to read company list before sign-in
GRANT SELECT ON public.companies TO anon;

-- Authenticated users access tables through RLS policies
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT ALL ON TABLES TO service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated, service_role;
