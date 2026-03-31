import { BadRequestException } from '@nestjs/common';
import { DomainFilterDslService } from '../../src/domain-filters/domain-filter-dsl.service';

describe('DomainFilterDslService', () => {
  const service = new DomainFilterDslService();

  it('converts valid rule into prisma where', () => {
    const where = service.toPrismaWhere('WORK_ORDER', {
      op: 'and',
      nodes: [
        { field: 'status', operator: 'eq', value: 'ASSIGNED' },
        { field: 'priority', operator: 'in', value: ['HIGH', 'CRITICAL'] },
      ],
    });

    expect(where).toEqual({
      AND: [
        { status: 'ASSIGNED' },
        { priority: { in: ['HIGH', 'CRITICAL'] } },
      ],
    });
  });

  it('rejects unsupported fields', () => {
    expect(() =>
      service.toPrismaWhere('CRM_CUSTOMER', {
        field: 'unknownField',
        operator: 'eq',
        value: 'x',
      }),
    ).toThrow(BadRequestException);
  });
});
