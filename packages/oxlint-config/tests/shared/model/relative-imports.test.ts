import { describe, it } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { Array, pipe, String } from 'effect';

import { RELATIVE_IMPORT_GLOBS } from '#src/shared/model/relative-imports.ts';

describe('the relative import globs', () => {
  it.each([
    {
      prefix: './',
    },
    {
      prefix: '../',
    },
  ])('match every specifier below $prefix, at any depth', ({ prefix }) => {
    assertTrue(Array.contains(RELATIVE_IMPORT_GLOBS, `${prefix}**`));
  });

  it('hold no glob whose single star stops at the first folder', () => {
    assertTrue(
      Array.every(RELATIVE_IMPORT_GLOBS, (glob) => {
        return pipe(glob, String.endsWith('/**'));
      }),
    );
  });
});
