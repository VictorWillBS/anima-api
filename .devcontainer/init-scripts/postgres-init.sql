-- Enable pgcrypto for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create application role with RLS enforcement
-- This role is used by the app at runtime (never BYPASSRLS)
CREATE ROLE anima_app WITH LOGIN PASSWORD 'anima_dev_app';
GRANT CONNECT ON DATABASE anima_dev TO anima_app;

-- Create admin role for migrations only (BYPASSRLS is intentional here)
CREATE ROLE anima_migrate WITH LOGIN PASSWORD 'anima_dev_migrate' BYPASSRLS;
GRANT CONNECT ON DATABASE anima_dev TO anima_migrate;
