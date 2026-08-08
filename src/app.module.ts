import { Module, NestModule, MiddlewareConsumer, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ConfigService } from '@nestjs/config';
import { IncomingMessage } from 'http';
import { AppConfigModule } from './config/config.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { HealthModule } from './modules/health/health.module';
import { EncryptionModule } from './modules/encryption/encryption.module';
import { RlsContextMiddleware } from './common/middleware/rls-context.middleware';
import { AppExceptionFilter } from './common/filters/app-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { Env } from './config/env.schema';

const SENSITIVE_PREFIXES = ['/patients', '/clinical-notes', '/appointments'];

function isSensitivePath(url: string): boolean {
  return SENSITIVE_PREFIXES.some((prefix) => url.startsWith(prefix));
}

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const isDev = config.get('NODE_ENV', { infer: true }) !== 'production';
        return {
          pinoHttp: {
            level: isDev ? 'debug' : 'info',
            transport: isDev ? { target: 'pino-pretty' } : undefined,
            redact: {
              paths: ['req.headers.authorization', 'req.headers.cookie'],
              censor: '[REDACTED]',
            },
            genReqId: (req: IncomingMessage) =>
              (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID(),
            customLogLevel: (
              _req: IncomingMessage,
              res: { statusCode: number },
              err: unknown,
            ) => {
              if (err || res.statusCode >= 500) return 'error';
              if (res.statusCode >= 400) return 'warn';
              return 'info';
            },
            serializers: {
              req: (req: {
                id: string;
                method: string;
                url: string;
                body?: unknown;
              }) => {
                const base = {
                  id: req.id,
                  method: req.method,
                  url: isSensitivePath(req.url) ? req.url.split('?')[0] : req.url,
                };
                if (isSensitivePath(req.url)) {
                  return base;
                }
                return { ...base, body: req.body };
              },
              res: (res: { statusCode: number }) => ({
                statusCode: res.statusCode,
              }),
            },
          },
        };
      },
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    SubscriptionsModule,
    HealthModule,
    EncryptionModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: AppExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RlsContextMiddleware)
      .exclude({ path: 'health', method: RequestMethod.ALL })
      .forRoutes('*');
  }
}
