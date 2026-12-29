import { assert, describe, it } from '@effect/vitest';
import { LICENSES_DIRECTORY } from '@microeinhundert/perihelion-typeface';
import { Array, pipe, Predicate, String } from 'effect';

import { packageOptions } from '#src/app/lib/package-options.ts';
import { LAUNCHER } from '#src/features/launcher-update/model/launcher-product.ts';

/**
 * How a Launcher 1.4.0 becomes an app.
 */
const OPTIONS = packageOptions('/launcher', {
  electron: '45.0.0',
  launcher: '1.4.0',
});

/**
 * The paths of the Launcher's folder that go into the app.
 */
const packaged = (paths: readonly string[]) => {
  const { ignore } = OPTIONS;

  return Array.filter(paths, (path) => {
    return Predicate.isFunction(ignore) && !ignore(path);
  });
};

describe('packageOptions', () => {
  it('makes an app that says of itself what a Version of the Launcher is signed as', () => {
    const { appBundleId, appVersion, executableName, name } = OPTIONS;

    assert.strictEqual(appVersion, '1.4.0');
    assert.strictEqual(appBundleId, 'com.microeinhundert.perihelion');
    assert.strictEqual(LAUNCHER.identifier, appBundleId);
    assert.strictEqual(LAUNCHER.executable, `${name}.app/Contents/MacOS/${executableName}`);
  });

  it('puts the manifest, the build and the voice into the app, and nothing else', () => {
    const paths = packaged([
      '',
      '/package.json',
      '/dist',
      '/dist/server/index.js',
      '/distant.ts',
      '/src/app/main.ts',
      '/tests/stand-in/dist/server/index.js',
      '/node_modules/effect',
      '/voice',
      '/voice/model.q8.gguf',
      '/voices.ts',
      '/voice/licenses',
      '/voice/licenses/notice.txt',
    ]);

    assert.deepStrictEqual(paths, ['', '/package.json', '/dist', '/dist/server/index.js', '/voice', '/voice/model.q8.gguf']);
  });

  it('puts the licences of the voice and of the typeface where people can read them', () => {
    const { extraResource } = OPTIONS;

    assert.include(extraResource, '/launcher/voice/licenses');
    assert.include(extraResource, LICENSES_DIRECTORY);
  });

  it('gives each thing beside its archive a name of its own, since the packager fails on two of one name', () => {
    const { extraResource = [] } = OPTIONS;

    const names = Array.map(Array.ensure(extraResource), (resource) => {
      return pipe(resource, String.split('/'), Array.lastNonEmpty);
    });

    assert.deepStrictEqual(names, ['perihelion.icns', 'licenses', 'typeface-licenses']);
  });

  it('gives the app its icon without the option that has the packager warn of a format there is none of', () => {
    const { extendInfo, extraResource, icon } = OPTIONS;

    assert.isUndefined(icon);
    assert.include(extraResource, '/launcher/src/app/perihelion.icns');
    assert.propertyVal(extendInfo, 'CFBundleIconFile', 'perihelion.icns');
  });

  it('makes an app for Apple silicon, signed ad hoc', () => {
    const { arch, electronVersion, osxSign, platform } = OPTIONS;

    assert.deepStrictEqual([platform, arch, electronVersion], ['darwin', 'arm64', '45.0.0']);
    assert.propertyVal(osxSign, 'identity', '-');
  });

  it('makes no app that is not signed', () => {
    assert.propertyVal(OPTIONS.osxSign, 'continueOnError', false);
  });

  it('puts the Launcher into an archive whose hash the app holds, which its fuses ask for', () => {
    const { asar, asarIntegrityDigest } = OPTIONS;

    assert.deepStrictEqual([asar, asarIntegrityDigest], [true, true]);
  });
});
