import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { isOlderThan, newestVersion, pluginVersion } from '#src/features/plugins/model/plugin-version.ts';

describe('plugin versions', () => {
  it('reads a plain semantic version and no other text', () => {
    assert.deepStrictEqual(Array.map(['1.2.3', '0.10.0', '0.10.0-beta', '1.2', 'v1.2.3', '1.2.3.4', ''], pluginVersion), [Option.some('1.2.3'), Option.some('0.10.0'), Option.none(), Option.none(), Option.none(), Option.none(), Option.none()]);
  });

  it('compares the numbers of a version, not its text', () => {
    assert.deepStrictEqual([isOlderThan('0.9.0', '0.10.0'), isOlderThan('0.10.0', '0.9.0'), isOlderThan('1.0.0', '1.0.0'), isOlderThan('1.9.9', '2.0.0'), isOlderThan('1.2.3', '1.2.10')], [true, false, false, true, true]);
  });

  it('finds the newest of the versions, none for none', () => {
    assert.deepStrictEqual(newestVersion(['0.9.0', '0.10.0', '0.2.0']), Option.some('0.10.0'));
    assert.deepStrictEqual(newestVersion([]), Option.none());
  });
});
