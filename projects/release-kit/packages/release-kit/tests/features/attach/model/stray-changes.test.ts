import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { strayChanges } from '#src/features/attach/model/stray-changes.ts';

describe('strayChanges', () => {
  it.effect.each<{
    readonly changed: string;
    readonly stray: boolean;
    readonly title: string;
  }>([
    {
      changed: 'packages/widgets/dist/widgets',
      stray: false,
      title: 'takes a declared path itself',
    },
    {
      changed: 'packages/widgets/dist/widgets/bin/widgets',
      stray: false,
      title: 'takes what lies in a declared folder',
    },
    {
      changed: 'packages/widgets/dist/widgets.txt',
      stray: true,
      title: 'names a file whose path only starts like a declared one',
    },
    {
      changed: 'packages/widgets/dist',
      stray: true,
      title: 'names a folder that holds more than a declared one',
    },
    {
      changed: 'dist/widgets',
      stray: true,
      title: 'names the same path elsewhere',
    },
  ])('$title', ({ changed, stray }) => {
    return Effect.sync(() => {
      assert.deepStrictEqual(strayChanges([changed], ['packages/widgets/dist/widgets']), stray ? [changed] : []);
    });
  });
});
