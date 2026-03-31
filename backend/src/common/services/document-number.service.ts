import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DocumentNumberService {
  constructor(private readonly prisma: PrismaService) {}

  private getClient(tx?: Prisma.TransactionClient): PrismaClient | Prisma.TransactionClient {
    return tx ?? this.prisma;
  }

  async next(prefix: string, tx?: Prisma.TransactionClient): Promise<string> {
    const client = this.getClient(tx);
    const now = new Date();
    const period = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

    const sequence = await client.documentSequence.upsert({
      where: {
        scope_period: {
          scope: prefix,
          period,
        },
      },
      update: {
        lastValue: { increment: 1 },
      },
      create: {
        scope: prefix,
        period,
        lastValue: 1,
      },
    });

    return `${prefix}-${period}-${String(sequence.lastValue).padStart(6, '0')}`;
  }
}
