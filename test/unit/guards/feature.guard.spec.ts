import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FeatureGuard } from '../../../src/common/guards/feature.guard';
import { SubscriptionRepository } from '../../../src/modules/subscriptions/subscription.repository';
import { ForbiddenException } from '../../../src/common/exceptions';

function buildMockContext(
  user: { id: string; email: string; tierId: string } | undefined,
): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

describe('FeatureGuard', () => {
  let guard: FeatureGuard;
  let reflector: jest.Mocked<Reflector>;
  let subscriptionRepo: jest.Mocked<SubscriptionRepository>;

  beforeEach(() => {
    reflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as jest.Mocked<Reflector>;
    subscriptionRepo = {
      findFeaturesByProfessionalId: jest.fn(),
    } as unknown as jest.Mocked<SubscriptionRepository>;
    guard = new FeatureGuard(reflector, subscriptionRepo);
  });

  it('returns true when no feature is required', async () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const ctx = buildMockContext({ id: 'p1', email: 'a@t.com', tierId: 't1' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('throws ForbiddenException with FEATURE_NOT_AVAILABLE when feature is missing', async () => {
    reflector.getAllAndOverride.mockReturnValue('clinical_notes.access');
    subscriptionRepo.findFeaturesByProfessionalId.mockResolvedValue(['patients.unlimited']);
    const ctx = buildMockContext({ id: 'p1', email: 'a@t.com', tierId: 't1' });
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
    await expect(guard.canActivate(ctx)).rejects.toMatchObject({ code: 'FEATURE_NOT_AVAILABLE', httpStatus: 403 });
  });

  it('returns true when feature is present in tier', async () => {
    reflector.getAllAndOverride.mockReturnValue('patients.unlimited');
    subscriptionRepo.findFeaturesByProfessionalId.mockResolvedValue(['patients.unlimited', 'appointments.basic']);
    const ctx = buildMockContext({ id: 'p1', email: 'a@t.com', tierId: 't1' });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('JwtAuthGuard runs before FeatureGuard: FeatureGuard depends on req.user', async () => {
    reflector.getAllAndOverride.mockReturnValue('some.feature');
    const ctx = buildMockContext(undefined);
    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });
});
