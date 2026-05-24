import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { FastifyRequest, FastifyReply } from 'fastify';
import { Logger } from 'nestjs-pino';

const SENSITIVE_PREFIXES = ['/patients', '/clinical-notes', '/appointments'];

function isSensitivePath(path: string): boolean {
  return SENSITIVE_PREFIXES.some((prefix) => path.startsWith(prefix));
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: Logger) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const response = context.switchToHttp().getResponse<FastifyReply>();
    const startTime = Date.now();
    const requestId = (request.id as string | undefined) ?? 'unknown';
    const path = (request.routerPath as string | undefined) ?? request.url;
    const sensitive = isSensitivePath(path);

    response.header('X-Request-Id', requestId);

    return next.handle().pipe(
      tap({
        next: () => {
          const logEntry: Record<string, unknown> = {
            method: request.method,
            path,
            statusCode: response.statusCode,
            durationMs: Date.now() - startTime,
            requestId,
          };
          if (!sensitive) {
            // Non-sensitive routes may include additional context; headers are already redacted by pino-http.
          }
          this.logger.log(logEntry);
        },
        error: (err: unknown) => {
          const logEntry: Record<string, unknown> = {
            method: request.method,
            path,
            durationMs: Date.now() - startTime,
            requestId,
            error: err instanceof Error ? err.message : String(err),
          };
          this.logger.error(logEntry);
        },
      }),
    );
  }
}
