import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array } from 'effect';

import { pickNewest } from '#src/features/install/model/pick-release.ts';
import { StagePlatform, StageRelease, StageVersion } from '#src/features/install/model/stage-release.ts';
import { A_RELEASE } from '#tests/helpers/scripted-source.ts';

/**
 * What the Launcher of these tests needs.
 */
const NEEDS = {
  apiVersion: 1,
  platform: StagePlatform.make('darwin-arm64'),
};

/**
 * A release of a version that fits.
 */
const releaseOf = (version: string) => {
  return StageRelease.make({
    ...A_RELEASE,
    version: StageVersion.make(version),
  });
};

describe('pickNewest', () => {
  it.each([
    {
      newest: '1.10.0',
      versions: ['1.2.0', '1.10.0', '1.9.0'],
    },
    {
      newest: '2.0.0',
      versions: ['2.0.0-rc.2', '2.0.0', '2.0.0-rc.10'],
    },
    {
      newest: '2.0.0-rc.10',
      versions: ['2.0.0-rc.2', '2.0.0-rc.10', '1.9.0'],
    },
  ])('takes $newest of $versions', ({ newest, versions }) => {
    assertSome(pickNewest(Array.map(versions, releaseOf), NEEDS), releaseOf(newest));
  });

  it('passes over a newer release for another machine or another version of the API', () => {
    const fitting = releaseOf('1.0.0');

    const others = [
      StageRelease.make({
        ...releaseOf('2.0.0'),
        platform: StagePlatform.make('win32-x64'),
      }),
      StageRelease.make({
        ...releaseOf('3.0.0'),
        apiVersion: 2,
      }),
    ];

    assertSome(pickNewest([...others, fitting], NEEDS), fitting);
    assertNone(pickNewest(others, NEEDS));
  });
});
