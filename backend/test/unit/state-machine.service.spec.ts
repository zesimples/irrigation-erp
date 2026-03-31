import { BadRequestException } from '@nestjs/common';
import { StateMachineService } from '../../src/state-machine/state-machine.service';

describe('StateMachineService', () => {
  const prismaStub: any = {
    stateTransitionEvent: {
      create: jest.fn(async () => undefined),
      findMany: jest.fn(async () => []),
    },
  };

  const service = new StateMachineService(prismaStub);

  beforeEach(() => {
    prismaStub.stateTransitionEvent.create.mockClear();
  });

  it('allows valid quotation transition and records event', async () => {
    await service.enforceAndRecord({
      entityType: 'QUOTATION',
      entityId: 'quote-1',
      fromState: 'DRAFT',
      toState: 'SUBMITTED',
      triggerAction: 'SUBMIT_QUOTATION',
      actorId: 'user-1',
    });

    expect(prismaStub.stateTransitionEvent.create).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid transitions', async () => {
    expect(() =>
      service.assertTransitionAllowed('QUOTATION', 'CONVERTED', 'SUBMITTED'),
    ).toThrow(BadRequestException);
  });
});
