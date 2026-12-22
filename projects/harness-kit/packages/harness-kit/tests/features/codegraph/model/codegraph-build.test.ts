import { assert, describe, it } from '@effect/vitest';
import { Array, Duration } from 'effect';

import { endLine, IndexBuild, indexBuildOf } from '#src/features/codegraph/model/codegraph-build.ts';

/**
 * How long ago the logs of these cases last changed: less than a build may stay idle.
 */
const IDLE = Duration.seconds(1);

describe('indexBuildOf', () => {
  it('reads the exit code of the last end line of the log', () => {
    const log = Array.join([endLine('0'), 'indexing', endLine('127'), ''], '\n');

    assert.deepStrictEqual(
      indexBuildOf(log, IDLE),
      IndexBuild.Failed({
        exitCode: 127,
      }),
    );
  });

  it.each([
    {
      code: '0x10',
    },
    {
      code: '1e3',
    },
    {
      code: '1.',
    },
    {
      code: '$?',
    },
    {
      code: '',
    },
  ])('takes a log whose end line names no exit code, "$code", for one of a build that runs', ({ code }) => {
    assert.deepStrictEqual(
      indexBuildOf(endLine(code), IDLE),
      IndexBuild.Running({
        idle: IDLE,
      }),
    );
  });
});
