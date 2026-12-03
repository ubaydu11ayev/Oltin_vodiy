import { Global, Module } from '@nestjs/common';
import { createInMemoryPrisma } from './in-memory-prisma';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [
    {
      provide: PrismaService,
      useFactory: () => {
        if (process.env.SKIP_DB_CONNECT === 'true' && process.env.NODE_ENV !== 'production') {
          return createInMemoryPrisma();
        }
        return new PrismaService();
      },
    },
  ],
  exports: [PrismaService],
})
export class PrismaModule {}

