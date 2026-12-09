import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Result } from 'effect';

import { requireNpmFloor } from '#src/shared/model/npm-floor.ts';

describe('npm floor', () => {
  it.each([
    {
      reported: '11.21.0',
    },
    {
      reported: '11.21.3\n',
    },
    {
      reported: '11.22.0',
    },
    {
      reported: '12.0.0',
    },
    {
      reported: '12.0.0-pre.1',
    },
  ])('accepts npm $reported', ({ reported }) => {
    assertSuccess(requireNpmFloor(reported), undefined);
  });

  it.each([
    {
      reported: '11.20.0',
    },
    {
      reported: '10.9.2',
    },
    {
      reported: '9.0.0',
    },
  ])('refuses npm $reported, naming the version needed', ({ reported }) => {
    const refused = Result.flip(requireNpmFloor(reported));

    assert.isTrue(Result.isSuccess(refused));
    assert.include(Result.getOrThrow(refused).message, `npm ${reported}`);
    assert.include(Result.getOrThrow(refused).message, 'npm 11.21.0 or later');
    assert.include(Result.getOrThrow(refused).fix, 'npm install --global npm@^11.21.0');
  });

  it('refuses a version it cannot read', () => {
    const refused = Result.flip(requireNpmFloor('not a version'));

    assert.include(Result.getOrThrow(refused).message, 'npm not a version');
  });
});
