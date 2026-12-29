import { assert, describe, it } from '@effect/vitest';

import { meetsSystem } from '#src/features/app-update/model/system-order.ts';

describe('A macOS and the oldest one an app runs on', () => {
  it.each<{
    readonly isMet: boolean;
    readonly minimum: string;
    readonly system: string;
  }>([
    {
      isMet: true,
      minimum: '13.0',
      system: '13.0',
    },
    {
      isMet: true,
      minimum: '13.0',
      system: '13',
    },
    {
      isMet: true,
      minimum: '13',
      system: '13.0.0',
    },
    {
      isMet: true,
      minimum: '9.9',
      system: '26.0.1',
    },
    {
      isMet: true,
      minimum: '13.9',
      system: '13.10',
    },
    {
      isMet: false,
      minimum: '13.0.1',
      system: '13.0',
    },
    {
      isMet: false,
      minimum: '13.10',
      system: '13.9.9',
    },
    {
      isMet: false,
      minimum: '26',
      system: '15.7.2',
    },
    {
      isMet: false,
      minimum: '13.0',
      system: 'unknown',
    },
    {
      isMet: false,
      minimum: '13.0',
      system: '',
    },
  ])('is met by $system where $minimum is asked: $isMet', ({ isMet, minimum, system }) => {
    assert.strictEqual(meetsSystem(system, minimum), isMet);
  });
});
