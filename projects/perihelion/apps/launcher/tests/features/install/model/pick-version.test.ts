import { describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Platform, VersionNumber } from '@microeinhundert/updates';
import { Array } from 'effect';

import { pickNewest } from '#src/features/install/model/pick-version.ts';
import { StageVersion } from '#src/features/install/model/stage-version.ts';
import { A_VERSION } from '#tests/helpers/scripted-source.ts';

/**
 * What the Launcher of these tests needs.
 */
const NEEDS = {
  apiVersion: 1,
  platform: Platform.make('darwin-arm64'),
};

/**
 * A Version of this number that fits.
 */
const versionOf = (version: string) => {
  return StageVersion.make({
    ...A_VERSION,
    version: VersionNumber.make(version),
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
    assertSome(pickNewest(Array.map(versions, versionOf), NEEDS), versionOf(newest));
  });

  it('passes over a newer Version for another machine or another version of the API', () => {
    const fitting = versionOf('1.0.0');

    const others = [
      StageVersion.make({
        ...versionOf('2.0.0'),
        platform: Platform.make('win32-x64'),
      }),
      StageVersion.make({
        ...versionOf('3.0.0'),
        apiVersion: 2,
      }),
    ];

    assertSome(pickNewest([...others, fitting], NEEDS), fitting);
    assertNone(pickNewest(others, NEEDS));
  });
});
