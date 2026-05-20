-- ==========================================
-- Defensive Infrastructure Security
-- Setup Read-Only Role for the Application
-- ==========================================

-- Note: Run this script as a database administrator (e.g., postgres)

-- 1. Create the read-only role (If it doesn't exist, this might fail, so we try to drop it first if we need a clean slate. 
-- For safety in a script, we'll just attempt to create it. In a real environment, handle password securely.)
DO
$do$
BEGIN
   IF NOT EXISTS (
      SELECT FROM pg_catalog.pg_roles
      WHERE  rolname = 'app_readonly_user') THEN
      CREATE ROLE app_readonly_user WITH LOGIN PASSWORD 'secure_readonly_password';
   END IF;
END
$do$;

-- 2. Grant CONNECT to the database (Assuming database name is smart_sql_db. Change if different)
GRANT CONNECT ON DATABASE smart_sql_db TO app_readonly_user;

-- 3. Grant USAGE on the public schema
GRANT USAGE ON SCHEMA public TO app_readonly_user;

-- 4. Grant SELECT permissions strictly on all current tables
GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_readonly_user;

-- 5. Ensure that future tables also automatically grant SELECT to this user
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_readonly_user;

-- Note: By default, users don't have INSERT, UPDATE, DELETE, or DROP privileges unless explicitly granted.
-- Since we only granted SELECT, they have zero permissions for DML/DDL modifications.
-- However, just to be absolutely sure we don't grant anything else accidentally:
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES IN SCHEMA public FROM app_readonly_user;
