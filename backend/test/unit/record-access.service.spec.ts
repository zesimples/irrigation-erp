import { ForbiddenException } from '@nestjs/common';
import { RecordAccessService } from '../../src/access-control/record-access.service';

describe('RecordAccessService', () => {
  const service = new RecordAccessService();

  it('restricts technician work-order scope to assigned records', () => {
    const where = service.workOrderWhere({
      id: 'tech-1',
      email: 'tech@test',
      fullName: 'Tech',
      roles: ['TECHNICIAN'],
      permissions: [],
      tokenVersion: 0,
    });

    expect(where).toEqual({ assignedTechnicianId: 'tech-1' });
  });

  it('blocks technician from unrelated work order', () => {
    expect(() =>
      service.assertWorkOrderAccess(
        {
          id: 'tech-1',
          email: 'tech@test',
          fullName: 'Tech',
          roles: ['TECHNICIAN'],
          permissions: [],
          tokenVersion: 0,
        },
        { assignedTechnicianId: 'other-tech' },
      ),
    ).toThrow(ForbiddenException);
  });
});
