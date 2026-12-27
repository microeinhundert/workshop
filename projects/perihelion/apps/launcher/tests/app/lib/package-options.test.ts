import { assert, describe, it } from '@effect/vitest';
import { Array, Predicate } from 'effect';

import { packageOptions } from '#src/app/lib/package-options.ts';

/**
 * The paths of the Launcher's folder that go into the app.
 */
const packaged = (paths: readonly string[]) => {
  const { ignore } = packageOptions('/launcher', '45.0.0');

  return Array.filter(paths, (path) => {
    return Predicate.isFunction(ignore) && !ignore(path);
  });
};

describe('packageOptions', () => {
  it('puts the manifest and the build into the app, and nothing else', () => {
    const paths = packaged(['', '/package.json', '/dist', '/dist/server/index.js', '/distant.ts', '/src/app/main.ts', '/tests/stand-in/dist/server/index.js', '/node_modules/effect']);

    assert.deepStrictEqual(paths, ['', '/package.json', '/dist', '/dist/server/index.js']);
  });

  it('makes an app for Apple silicon, signed ad hoc', () => {
    const { arch, osxSign, platform } = packageOptions('/launcher', '45.0.0');

    assert.deepStrictEqual([platform, arch], ['darwin', 'arm64']);
    assert.propertyVal(osxSign, 'identity', '-');
  });

  it('makes no app that is not signed', () => {
    const { osxSign } = packageOptions('/launcher', '45.0.0');

    assert.propertyVal(osxSign, 'continueOnError', false);
  });

  it('puts the Launcher into an archive whose hash the app holds, which its fuses ask for', () => {
    const { asar, asarIntegrityDigest } = packageOptions('/launcher', '45.0.0');

    assert.deepStrictEqual([asar, asarIntegrityDigest], [true, true]);
  });
});
