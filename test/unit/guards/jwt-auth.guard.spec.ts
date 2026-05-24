import { JwtAuthGuard } from '../../../src/common/guards/jwt-auth.guard';
import { UnauthorizedException } from '../../../src/common/exceptions';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  beforeEach(() => {
    guard = new JwtAuthGuard();
  });

  it('throws UnauthorizedException when no user', () => {
    expect(() => guard.handleRequest(null, null)).toThrow(UnauthorizedException);
  });

  it('throws UnauthorizedException when error is present', () => {
    const err = new Error('Invalid token');
    expect(() => guard.handleRequest(err, null)).toThrow(UnauthorizedException);
  });

  it('returns user when valid', () => {
    const user = { id: 'prof-1', email: 'a@test.com', tierId: 'tier-1' };
    const result = guard.handleRequest(null, user);
    expect(result).toBe(user);
  });
});
