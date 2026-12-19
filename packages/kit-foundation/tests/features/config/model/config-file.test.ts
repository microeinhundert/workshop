import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Option } from 'effect';

import { ConfigInvalid, ConfigLoosened, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import { invalidConfig, loosenedConfig, missingExport, outdatedImportConfig, swappedBundle, unloadableConfig } from '#src/features/config/model/config-file.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * A file that extends another, with the files of its chain.
 */
const FILE = {
  files: ['/work/central.json', '/work/demo.config.json'],
  path: '/work/demo.config.json',
};

describe('Config file', () => {
  it('words an invalid configuration in the tool’s terms', () => {
    deepStrictEqual(
      invalidConfig(DEMO_TOOL, FILE, 'it lists nothing'),
      ConfigInvalid.make({
        files: FILE.files,
        fix: 'Correct /work/demo.config.json, then run `demo-kit config check` until it passes.',
        message: 'The demo configuration /work/demo.config.json is invalid: it lists nothing.',
      }),
    );
  });

  it('words an unloadable configuration in the tool’s terms', () => {
    deepStrictEqual(
      unloadableConfig(DEMO_TOOL, FILE, 'it is empty'),
      ConfigUnloadable.make({
        files: FILE.files,
        fix: 'Make /work/demo.config.json load (a JSON file holds one JSON object; a TypeScript file default-exports `defineConfig({ … })` and imports only what resolves from its folder), then run `demo-kit config check` until it passes.',
        message: 'The demo configuration /work/demo.config.json could not be loaded: it is empty.',
      }),
    );
  });

  it('reads the module and the name from Node’s refusal of an import whose module lacks the name', () => {
    deepStrictEqual(
      missingExport(new SyntaxError("The requested module '@demo/kit' does not provide an export named 'NEWER'")),
      Option.some({
        module: '@demo/kit',
        name: 'NEWER',
      }),
    );
  });

  it('reads no refused import from any other failure', () => {
    deepStrictEqual(missingExport(new SyntaxError('Unexpected token')), Option.none());
    deepStrictEqual(missingExport(new TypeError("The requested module 'x' does not provide an export named 'y'")), Option.none());
    deepStrictEqual(missingExport('not an error'), Option.none());
  });

  it('words an import a package’s installed build lacks as a build older than the configuration', () => {
    deepStrictEqual(
      outdatedImportConfig(DEMO_TOOL, FILE, {
        module: '@demo/kit',
        name: 'NEWER',
      }),
      ConfigUnloadable.make({
        files: FILE.files,
        fix: 'Rebuild @demo/kit where it is built from source in this repository (`npm run build -w @demo/kit`; retry in a moment if a build of it runs now), or update it to the version the configuration was written for, then run `demo-kit config check` until it passes.',
        message: 'The demo configuration /work/demo.config.json could not be loaded: it imports `NEWER` from `@demo/kit`, which the installed build of @demo/kit does not export, so that build is older than the configuration.',
      }),
    );
  });

  it('words an import a bundle’s chunk lacks as a bundle a build is rewriting, to retry', () => {
    deepStrictEqual(
      outdatedImportConfig(DEMO_TOOL, FILE, {
        module: './Latch-f93e0d6b.mjs',
        name: 'Fy',
      }),
      ConfigUnloadable.make({
        files: FILE.files,
        fix: 'Retry in a moment, once the build that rewrites the bundle has finished; if it fails again, rebuild the package whose bundle it is and run `demo-kit config check` until it passes.',
        message: 'The demo configuration /work/demo.config.json could not be loaded: `./Latch-f93e0d6b.mjs` does not export `Fy`, as when a bundle it loads holds the chunks of two builds while a build rewrites it.',
      }),
    );
  });

  it('reads a bundle swapped under a running load from the TypeError of a missing bind and the runLoop failure', () => {
    deepStrictEqual(swappedBundle(new TypeError("Cannot read properties of undefined (reading 'bind')")), true);
    deepStrictEqual(swappedBundle(new Error('Fiber.runLoop: Not a valid effect: undefined')), true);
    deepStrictEqual(swappedBundle('Fiber.runLoop: Not a valid effect: undefined'), true);
    deepStrictEqual(swappedBundle(new TypeError("Cannot read properties of undefined (reading 'map')")), false);
    deepStrictEqual(swappedBundle(new TypeError("Cannot read properties of null (reading 'bind')")), false);
    deepStrictEqual(swappedBundle('not an error'), false);
    deepStrictEqual(swappedBundle(undefined), false);
  });

  it('lists every loosening of a configuration that loosens the one it extends', () => {
    deepStrictEqual(
      loosenedConfig(DEMO_TOOL, FILE, ['rule one lowers its level', 'rule two allows b']),
      ConfigLoosened.make({
        files: FILE.files,
        fix: 'Remove those changes from /work/demo.config.json: a configuration that extends another one may only add rules and narrow their allows. Loosen a rule in the extended configuration itself.',
        message: 'The demo configuration /work/demo.config.json loosens the configuration it extends: rule one lowers its level; rule two allows b.',
      }),
    );
  });
});
