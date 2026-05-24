-- Creates the two runtime roles expected by the app and RLS migrations.
-- Runs once on first container start (docker-entrypoint-initdb.d).

CREATE USER anima_app WITH PASSWORD 'anima_dev_app';
CREATE USER anima_migrate WITH PASSWORD 'anima_dev_migrate' BYPASSRLS;

GRANT CONNECT ON DATABASE anima_dev TO anima_app;
GRANT CONNECT ON DATABASE anima_dev TO anima_migrate;

-- anima_migrate needs CREATESCHEMA to run Prisma migrations
ALTER USER anima_migrate CREATEDB;
