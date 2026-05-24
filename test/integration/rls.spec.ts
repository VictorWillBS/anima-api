/**
 * RLS Integration Tests
 *
 * These tests require a live PostgreSQL database with the RLS migration applied.
 * Run with: DATABASE_URL=<migrate_url> DATABASE_MIGRATION_URL=<migrate_url> pnpm test:integration
 *
 * The migrate client bypasses RLS (BYPASSRLS role) to seed cross-tenant data.
 * The app client enforces RLS — it must only see rows belonging to the current tenant.
 */

import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';

const MIGRATE_URL =
  process.env['DATABASE_MIGRATION_URL'] ?? process.env['DATABASE_URL'] ?? '';
const APP_URL = process.env['DATABASE_URL'] ?? '';

describe('RLS tenant isolation', () => {
  let migrate: PrismaClient;
  let app: PrismaClient;
  let tenantAId: string;
  let tenantBId: string;
  let tenantAPatientId: string;
  let tenantBPatientId: string;

  beforeAll(async () => {
    migrate = new PrismaClient({ datasources: { db: { url: MIGRATE_URL } } });
    app = new PrismaClient({ datasources: { db: { url: APP_URL } } });
    await migrate.$connect();
    await app.$connect();

    tenantAId = randomUUID();
    tenantBId = randomUUID();

    // Seed two professionals via migrate client (bypasses RLS)
    await migrate.$executeRawUnsafe(
      `INSERT INTO professionals (id, full_name, email, cpf, password_hash, professional_type, created_at, updated_at)
       VALUES ($1, 'Tenant A', $2, '111.111.111-11', 'hash', 'psicologo', now(), now())`,
      tenantAId,
      `tenant-a-${tenantAId}@test.com`,
    );
    await migrate.$executeRawUnsafe(
      `INSERT INTO professionals (id, full_name, email, cpf, password_hash, professional_type, created_at, updated_at)
       VALUES ($1, 'Tenant B', $2, '222.222.222-22', 'hash', 'psicologo', now(), now())`,
      tenantBId,
      `tenant-b-${tenantBId}@test.com`,
    );

    tenantAPatientId = randomUUID();
    tenantBPatientId = randomUUID();

    await migrate.$executeRawUnsafe(
      `INSERT INTO patients (id, professional_id, full_name, created_at, updated_at)
       VALUES ($1, $2, 'Patient A', now(), now())`,
      tenantAPatientId,
      tenantAId,
    );
    await migrate.$executeRawUnsafe(
      `INSERT INTO patients (id, professional_id, full_name, created_at, updated_at)
       VALUES ($1, $2, 'Patient B', now(), now())`,
      tenantBPatientId,
      tenantBId,
    );
  });

  afterAll(async () => {
    // Clean up test data via migrate client
    await migrate.$executeRawUnsafe(
      `DELETE FROM patients WHERE id IN ($1, $2)`,
      tenantAPatientId,
      tenantBPatientId,
    );
    await migrate.$executeRawUnsafe(
      `DELETE FROM professionals WHERE id IN ($1, $2)`,
      tenantAId,
      tenantBId,
    );
    await migrate.$disconnect();
    await app.$disconnect();
  });

  it('tenant A context returns only tenant A patients', async () => {
    const rows = await app.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL app.current_professional_id = $1`,
        tenantAId,
      );
      return tx.$queryRaw<{ id: string }[]>`SELECT id FROM patients`;
    });

    const ids = rows.map((r) => r.id);
    expect(ids).toContain(tenantAPatientId);
    expect(ids).not.toContain(tenantBPatientId);
  });

  it('tenant B context returns only tenant B patients', async () => {
    const rows = await app.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL app.current_professional_id = $1`,
        tenantBId,
      );
      return tx.$queryRaw<{ id: string }[]>`SELECT id FROM patients`;
    });

    const ids = rows.map((r) => r.id);
    expect(ids).toContain(tenantBPatientId);
    expect(ids).not.toContain(tenantAPatientId);
  });

  it('sentinel context returns no patients', async () => {
    const rows = await app.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL app.current_professional_id = $1`,
        '00000000-0000-0000-0000-000000000000',
      );
      return tx.$queryRaw<{ id: string }[]>`SELECT id FROM patients`;
    });

    const ids = rows.map((r) => r.id);
    expect(ids).not.toContain(tenantAPatientId);
    expect(ids).not.toContain(tenantBPatientId);
  });
});
