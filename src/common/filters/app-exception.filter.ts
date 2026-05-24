import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  Injectable,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { Prisma } from '@prisma/client';
import { AppException } from '../exceptions/app.exception';
import { RlsViolationException } from '../exceptions/rls-violation.exception';
import { NotFoundException } from '../exceptions/not-found.exception';
import { AuditLogRepository } from '../../modules/audit/audit-log.repository';

interface RequestWithUser extends FastifyRequest {
  user?: { id: string; email: string; tierId: string };
}

@Injectable()
@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  constructor(private readonly auditLog: AuditLogRepository) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<RequestWithUser>();
    const requestId = (request.id as string | undefined) ?? 'unknown';

    if (this.isPrismaRlsError(exception)) {
      const rlsException = new RlsViolationException(
        'Resource not found',
        exception,
      );
      void this.auditLog
        .record({
          professionalId: request.user?.id,
          action: 'cross_tenant_access_blocked',
          resourceType: 'unknown',
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          metadata: { requestId },
        })
        .catch(() => undefined);

      response.status(rlsException.httpStatus).send({
        error: {
          code: rlsException.code,
          message: 'Not found',
          requestId,
        },
      });
      return;
    }

    if (exception instanceof NotFoundException && this.isCrossTenantAccess(exception)) {
      void this.auditLog
        .record({
          professionalId: request.user?.id,
          action: 'cross_tenant_access_blocked',
          resourceType: 'unknown',
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
          metadata: { requestId, message: exception.message },
        })
        .catch(() => undefined);

      response.status(404).send({
        error: {
          code: 'NOT_FOUND',
          message: 'Not found',
          requestId,
        },
      });
      return;
    }

    if (exception instanceof AppException) {
      response.status(exception.httpStatus).send({
        error: {
          code: exception.code,
          message: exception.message,
          requestId,
        },
      });
      return;
    }

    // Non-AppException: log with stack, return generic 500
    console.error('[AppExceptionFilter] Unhandled exception:', exception);
    response.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
        requestId,
      },
    });
  }

  private isPrismaRlsError(exception: unknown): boolean {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // P2025 = Record not found (can be RLS denial appearing as "not found")
      if (exception.code === 'P2025') return false;
    }
    if (exception instanceof Prisma.PrismaClientUnknownRequestError) {
      const msg = exception.message;
      // PostgreSQL error 42501 = insufficient_privilege (RLS denial)
      return msg.includes('42501') || msg.includes('insufficient_privilege');
    }
    // Raw PG error bubbled without Prisma wrapping
    if (exception instanceof Error) {
      return (
        exception.message.includes('42501') ||
        exception.message.includes('insufficient_privilege') ||
        exception.message.includes('new row violates row-level security policy')
      );
    }
    return false;
  }

  private isCrossTenantAccess(exception: NotFoundException): boolean {
    return (exception.cause as { crossTenant?: boolean } | undefined)?.crossTenant === true;
  }
}
