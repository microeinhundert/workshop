import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * The folder every path is checked against.
 */
const ROOT = '/work/repository';

layer(NodeServices.layer)('liesWithin', (it) => {
  it.effect.each([
    {
      case: 'the folder itself',
      file: ROOT,
      want: true,
    },
    {
      case: 'a path below it',
      file: `${ROOT}/apps/site`,
      want: true,
    },
    {
      case: 'a folder whose name starts with two dots',
      file: `${ROOT}/..cache`,
      want: true,
    },
    {
      case: 'a path below a folder whose name is two dots and more',
      file: `${ROOT}/..x/y`,
      want: true,
    },
    {
      case: 'the parent folder',
      file: '/work',
      want: false,
    },
    {
      case: 'a sibling of the folder',
      file: '/work/x',
      want: false,
    },
    {
      case: 'a sibling whose name starts with the folder name',
      file: `${ROOT}-copy/x`,
      want: false,
    },
  ])('$case: $want', ({ file, want }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      assert.strictEqual(liesWithin(path, file, ROOT), want);
    });
  });
});
