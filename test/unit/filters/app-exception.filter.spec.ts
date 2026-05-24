import { ArgumentsHost } from '@nestjs/common';
import { AppExceptionFilter } from '../../../src/common/filters/app-exception.filter';
import { AuditLogRepository } from '../../../src/modules/audit/audit-log.repository';
import {
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  ValidationException,
  RlsViolationException,
} from '../../../src/common/exceptions';

function buildMockHost(
  requestOverrides: Record<string, unknown> = {},
): ArgumentsHost {
  const mockResponse = {
    status: jest.fn().mockReturnThis(),
    send: jest.fn(),
  };
  const mockRequest = {
    id: 'test-request-id',
    ip: '127.0.0.1',
    headers: { 'user-agent': 'test-agent' },
    user: undefined,
    ...requestOverrides,
  };
  return {
    switchToHttp: () => ({
      getResponse: () => mockResponse,
      getRequest: () => mockRequest,
    }),
  } as unknown as ArgumentsHost;
}

describe('AppExceptionFilter', () => {
  let filter: AppExceptionFilter;
  let auditLog: jest.Mocked<AuditLogRepository>;

  beforeEach(() => {
    auditLog = {
      record: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<AuditLogRepository>;
    filter = new AppExceptionFilter(auditLog);
  });

  it('serializes NotFoundException as 404 with NOT_FOUND code', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new NotFoundException('Resource not found'), host);

    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.send).toHaveBeenCalledWith({
      error: { code: 'NOT_FOUND', message: 'Resource not found', requestId: 'test-request-id' },
    });
  });

  it('serializes UnauthorizedException as 401', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new UnauthorizedException('Unauthorized'), host);

    expect(response.status).toHaveBeenCalledWith(401);
    expect(response.send).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code: 'UNAUTHORIZED' }) }),
    );
  });

  it('serializes ForbiddenException as 403', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new ForbiddenException('Forbidden', 'FEATURE_NOT_AVAILABLE'), host);

    expect(response.status).toHaveBeenCalledWith(403);
    expect(response.send).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.objectContaining({ code: 'FEATURE_NOT_AVAILABLE' }) }),
    );
  });

  it('serializes ValidationException as 400', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new ValidationException('Invalid input'), host);

    expect(response.status).toHaveBeenCalledWith(400);
  });

  it('RlsViolationException returns 404, never 403', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new RlsViolationException('RLS denied'), host);

    expect(response.status).toHaveBeenCalledWith(404);
  });

  it('cross-tenant NotFoundException triggers audit log and returns 404', async () => {
    const host = buildMockHost({ user: { id: 'prof-b', email: 'b@test.com', tierId: 't1' } });
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    const crossTenantException = new NotFoundException('Patient not found', {
      crossTenant: true,
    });
    filter.catch(crossTenantException, host);

    await new Promise((r) => setTimeout(r, 0));

    expect(response.status).toHaveBeenCalledWith(404);
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'cross_tenant_access_blocked',
        professionalId: 'prof-b',
      }),
    );
  });

  it('unknown error returns 500 with INTERNAL_ERROR code without leaking details', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new Error('internal secret'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.send).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred',
        }),
      }),
    );
  });

  it('error response always includes requestId', () => {
    const host = buildMockHost();
    const response = host.switchToHttp().getResponse() as {
      status: jest.Mock;
      send: jest.Mock;
    };

    filter.catch(new NotFoundException('not found'), host);

    const body = (response.send.mock.calls[0] as [{ error: { requestId: string } }])[0];
    expect(body.error.requestId).toBe('test-request-id');
  });
});
