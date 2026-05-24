import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { LoggingInterceptor } from '../../../src/common/interceptors/logging.interceptor';
import { Logger } from 'nestjs-pino';

function buildMockContext(url: string): ExecutionContext {
  const mockResponse = {
    statusCode: 200,
    header: jest.fn(),
  };
  const mockRequest = {
    method: 'GET',
    url,
    routerPath: url,
    id: 'test-req-id',
    headers: {},
  };
  return {
    switchToHttp: () => ({
      getRequest: () => mockRequest,
      getResponse: () => mockResponse,
    }),
  } as unknown as ExecutionContext;
}

function buildMockHandler(value?: unknown): CallHandler {
  return {
    handle: () => (value instanceof Error ? throwError(() => value) : of(value ?? {})),
  };
}

describe('LoggingInterceptor', () => {
  let interceptor: LoggingInterceptor;
  let logger: jest.Mocked<Logger>;

  beforeEach(() => {
    logger = {
      log: jest.fn(),
      error: jest.fn(),
    } as unknown as jest.Mocked<Logger>;
    interceptor = new LoggingInterceptor(logger);
  });

  it('logs method, path, statusCode, durationMs, requestId', (done) => {
    const ctx = buildMockContext('/health');
    interceptor.intercept(ctx, buildMockHandler()).subscribe({
      complete: () => {
        expect(logger.log).toHaveBeenCalledWith(
          expect.objectContaining({
            method: 'GET',
            path: '/health',
            statusCode: 200,
            requestId: 'test-req-id',
          }),
        );
        const firstCall = (logger.log.mock.calls as unknown[][])[0] as Record<string, unknown>[];
        expect(firstCall[0]).toHaveProperty('durationMs');
        done();
      },
    });
  });

  it('does not include body fields for /patients prefix', (done) => {
    const ctx = buildMockContext('/patients/123');
    interceptor.intercept(ctx, buildMockHandler({ name: 'Alice', cpf: '000' })).subscribe({
      complete: () => {
        const calls = logger.log.mock.calls as unknown[][];
        const logArg = (calls[0] as Record<string, unknown>[])[0] as Record<string, unknown>;
        expect(logArg).not.toHaveProperty('body');
        done();
      },
    });
  });

  it('does not include body fields for /clinical-notes prefix', (done) => {
    const ctx = buildMockContext('/clinical-notes/abc');
    interceptor.intercept(ctx, buildMockHandler()).subscribe({
      complete: () => {
        const calls = logger.log.mock.calls as unknown[][];
        const logArg = (calls[0] as Record<string, unknown>[])[0] as Record<string, unknown>;
        expect(logArg).not.toHaveProperty('body');
        done();
      },
    });
  });

  it('does not include body fields for /appointments prefix', (done) => {
    const ctx = buildMockContext('/appointments');
    interceptor.intercept(ctx, buildMockHandler()).subscribe({
      complete: () => {
        const calls = logger.log.mock.calls as unknown[][];
        const logArg = (calls[0] as Record<string, unknown>[])[0] as Record<string, unknown>;
        expect(logArg).not.toHaveProperty('body');
        done();
      },
    });
  });

  it('includes requestId in X-Request-Id response header', () => {
    const ctx = buildMockContext('/health');
    const response = ctx.switchToHttp().getResponse() as { header: jest.Mock };
    interceptor.intercept(ctx, buildMockHandler()).subscribe();
    expect(response.header).toHaveBeenCalledWith('X-Request-Id', 'test-req-id');
  });

  it('logs error with requestId on exception', (done) => {
    const ctx = buildMockContext('/health');
    interceptor.intercept(ctx, buildMockHandler(new Error('boom'))).subscribe({
      error: () => {
        expect(logger.error).toHaveBeenCalledWith(
          expect.objectContaining({ requestId: 'test-req-id' }),
        );
        done();
      },
    });
  });
});
