import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { installedVersion, pinnedVersion, versionVerdict } from '#src/features/toolchain/model/version-pin.ts';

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
        versionVerdict('exact', '1.4.8', '1.4.8'),
        versionVerdict('exact', '1.4.9', '1.4.8'),
        versionVerdict('prefix', '3.3.6', '3.3'),
        versionVerdict('prefix', '3.3.6', '3.3.6'),
        versionVerdict('prefix', '3.30.1', '3.3'),
        versionVerdict('prefix', '2.6.10', '3.3'),
        versionVerdict('major', '24.1.0', '24'),
        versionVerdict('major', '20.9.0', '24'),
      ],
      ['same', 'different', 'same', 'same', 'different', 'different', 'same', 'different'],
    );
  });

  it('compares at least: older and another major differ, the same and newer do not', () => {
    assert.deepStrictEqual(
      [
        versionVerdict('atLeast', '1.4.7', '1.4.8'),
        versionVerdict('atLeast', '1.4.8', '1.4.8'),
        versionVerdict('atLeast', '1.4.9', '1.4.8'),
        versionVerdict('atLeast', '1.5.0', '1.4.8'),
        versionVerdict('atLeast', '2.0.0', '1.4.8'),
        versionVerdict('atLeast', '0.9.0', '1.4.8'),
        versionVerdict('atLeast', '24.0.0', '24'),
        versionVerdict('atLeast', '24.1.0', '24'),
      ],
      ['different', 'same', 'newer', 'newer', 'different', 'different', 'same', 'newer'],
    );
  });

  it('orders prerelease tags as semver orders them', () => {
    assert.deepStrictEqual(
      [
        versionVerdict('atLeast', '1.0.0-alpha', '1.0.0'),
        versionVerdict('atLeast', '1.0.0', '1.0.0-rc.1'),
        versionVerdict('atLeast', '1.0.0-alpha.1', '1.0.0-alpha'),
        versionVerdict('atLeast', '1.0.0-alpha.beta', '1.0.0-alpha.1'),
        versionVerdict('atLeast', '1.0.0-beta.2', '1.0.0-beta.11'),
        versionVerdict('atLeast', '1.0.0-rc.1', '1.0.0-rc.1'),
      ],
      ['different', 'newer', 'newer', 'newer', 'different', 'same'],
    );
  });

  it('reads a prerelease tag of a printed version, which the other comparisons ignore', () => {
    assert.deepStrictEqual(Array.map(['v1.2.3-rc.1 (build)', '1.2.3'], installedVersion), [Option.some('1.2.3-rc.1'), Option.some('1.2.3')]);
    assert.deepStrictEqual([versionVerdict('exact', '1.2.3-rc.1', '1.2.3'), versionVerdict('atLeast', '1.2.4', '1.2.3'), versionVerdict('atLeast', '1.2.2', '1.2.3')], ['same', 'newer', 'different']);
  });
});
