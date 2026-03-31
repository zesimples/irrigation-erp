import { deterministicGenerator } from '../../prisma/factories/uat-scenario.factory';

describe('UAT deterministic factory helpers', () => {
  it('produces repeatable sequence for same seed', () => {
    const first = deterministicGenerator(123);
    const second = deterministicGenerator(123);

    const firstValues = [first(), first(), first()];
    const secondValues = [second(), second(), second()];

    expect(firstValues).toEqual(secondValues);
  });

  it('produces different sequence for different seeds', () => {
    const a = deterministicGenerator(123)();
    const b = deterministicGenerator(456)();
    expect(a).not.toBe(b);
  });
});
