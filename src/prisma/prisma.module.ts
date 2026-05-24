import { Global, Module } from '@nestjs/common';
import { PrismaAppService, PrismaMigrateService } from './prisma.service';

export const PRISMA_APP = Symbol('PRISMA_APP');
export const PRISMA_MIGRATE = Symbol('PRISMA_MIGRATE');

@Global()
@Module({
  providers: [
    PrismaAppService,
    PrismaMigrateService,
    { provide: PRISMA_APP, useExisting: PrismaAppService },
    { provide: PRISMA_MIGRATE, useExisting: PrismaMigrateService },
  ],
  exports: [PrismaAppService, PrismaMigrateService, PRISMA_APP, PRISMA_MIGRATE],
})
export class PrismaModule {}
