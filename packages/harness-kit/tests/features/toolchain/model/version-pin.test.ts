import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { installedVersion, pinnedVersion, versionMatches } from '#src/features/toolchain/model/version-pin.ts';

describe('version pins', () => {
  it('reads the first dotted version a tool prints, without its v or patch level', () => {
    assert.deepStrictEqual(Array.map(['v20.9.0\n', 'ruby 2.6.10p210 (2022-04-12 revision 0) [x86_64-darwin]', 'tracker-cli version 1.4.8', 'no version here', '24'], installedVersion), [
      Option.some('20.9.0'),
      Option.some('2.6.10'),
      Option.some('1.4.8'),
      Option.none(),
      Option.none(),
    ]);
  });

  it('reads a pin file without its whitespace, v or ruby- prefix, and finds no pin in an alias', () => {
    assert.deepStrictEqual(Array.map(['24\n', 'v20.9.0', ' ruby-3.3.6 \n', '3.3', 'lts/jod', ''], pinnedVersion), [Option.some('24'), Option.some('20.9.0'), Option.some('3.3.6'), Option.some('3.3'), Option.none(), Option.none()]);
  });

  it('compares exactly, by prefix and by major', () => {
    assert.deepStrictEqual(
      [
        versionMatches('exact', '1.4.8', '1.4.8'),
        versionMatches('exact', '1.4.9', '1.4.8'),
        versionMatches('prefix', '3.3.6', '3.3'),
        versionMatches('prefix', '3.3.6', '3.3.6'),
        versionMatches('prefix', '3.30.1', '3.3'),
        versionMatches('prefix', '2.6.10', '3.3'),
        versionMatches('major', '24.1.0', '24'),
        versionMatches('major', '20.9.0', '24'),
      ],
      [true, false, true, true, false, false, true, false],
    );
  });
});
