import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Function } from 'effect';

import { isNewer, pickNewest } from '#src/features/install/model/pick-version.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';
import type { ViewerVersion } from '#tests/helpers/example-products.ts';
import { A_VERSION } from '#tests/helpers/scripted-source.ts';

/**
 * A Version of this number, for the machine and with the protocol of every one of these tests.
 */
const versionOf = (version: string): ViewerVersion => {
  return {
    ...A_VERSION,
    version: VersionNumber.make(version),
  };
};

/**
 * Whether a Version speaks the protocol of these tests.
 */
const isFitting = ({ protocol }: ViewerVersion) => {
  return protocol === A_VERSION.protocol;
};

describe('Picking a Version', () => {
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
    assertSome(pickNewest(Array.map(versions, versionOf), Function.constTrue), versionOf(newest));
  });

  it('passes over a newer Version that does not fit', () => {
    const fitting = versionOf('1.0.0');

    const other: ViewerVersion = {
      ...versionOf('3.0.0'),
      protocol: A_VERSION.protocol + 1,
    };

    assertSome(pickNewest([other, fitting], isFitting), fitting);
    assertNone(pickNewest([other], isFitting));
  });

  it.each([
    {
      expected: true,
      known: '1.9.0',
      version: '1.10.0',
    },
    {
      expected: true,
      known: '2.0.0-rc.1',
      version: '2.0.0',
    },
    {
      expected: false,
      known: '1.10.0',
      version: '1.10.0',
    },
    {
      expected: false,
      known: '1.10.0',
      version: '1.9.0',
    },
    {
      expected: false,
      known: '1.0.0+first',
      version: '1.0.0+second',
    },
  ])('says $expected of whether $version is newer than $known', ({ expected, known, version }) => {
    assert.strictEqual(isNewer(VersionNumber.make(version), VersionNumber.make(known)), expected);
  });
});
