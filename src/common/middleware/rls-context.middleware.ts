import { Injectable, NestMiddleware } from '@nestjs/common';
import { FastifyRequest, FastifyReply } from 'fastify';
import { PrismaAppService } from '../../prisma/prisma.service';
import type { Prisma } from '@prisma/client';

const RLS_SENTINEL = '00000000-0000-0000-0000-000000000000';

export type RlsTransactionClient = Prisma.TransactionClient;

export interface RlsRequest extends FastifyRequest {
  user?: { id: string; email: string; tierId: string };
  rlsTx?: RlsTransactionClient;
  professionalId?: string;
}

@Injectable()
export class RlsContextMiddleware implements NestMiddleware {
  constructor(private readonly prisma: PrismaAppService) {}

  use(req: RlsRequest, res: FastifyReply, next: () => void): void {
    const professionalId = req.user?.id ?? RLS_SENTINEL;
    req.professionalId = professionalId;

    let resolveTransaction!: (value: null) => void;
    let rejectTransaction!: (reason: unknown) => void;

    const requestComplete = new Promise<null>((resolve, reject) => {
      resolveTransaction = resolve;
      rejectTransaction = reject;
    });

    res.raw.on('finish', () => resolveTransaction(null));
    res.raw.on('error', (err: Error) => rejectTransaction(err));

    this.prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `SET LOCAL app.current_professional_id = $1`,
          professionalId,
        );
        req.rlsTx = tx;
        next();
        await requestComplete;
      })
      .catch(() => {
        // Transaction ended (response sent or error) — safe to ignore
      });
  }
}
