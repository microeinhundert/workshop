import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failingFileSystem } from '@microeinhundert/test-kit/shared/lib/failing-file-system.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Option, Path, PlatformError } from 'effect';

import { configPathIn } from '#src/features/config/lib/config-discovery.ts';
import { ConfigInvalid, ConfigNotFound } from '#src/features/config/model/config-failures.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * A JSON configuration without entries.
 */
const JSON_CONFIG = {
  rules: [],
};

/**
 * A TypeScript configuration without entries.
 */
const TS_CONFIG = 'export default { rules: [] };\n';

/**
 * The failure of an existence check that the file system could not answer for a reason it does not know, as
 * `failingFileSystem` fails it.
 */
const UNKNOWN_EXISTS = PlatformError.systemError({
  _tag: 'Unknown',
  method: 'exists',
  module: 'FileSystem',
});

layer(NodeServices.layer)('Config discovery', (it) => {
  it.effect('finds the JSON configuration named after the tool', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.json': JSON_CONFIG,
      });

      const found = yield* configPathIn(DEMO_TOOL, root, Option.none());

      assert.strictEqual(found, path.join(root, 'demo.config.json'));
    });
  });

  it.effect('finds the TypeScript configuration named after the tool', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.ts': TS_CONFIG,
      });

      const found = yield* configPathIn(DEMO_TOOL, root, Option.none());

      assert.strictEqual(found, path.join(root, 'demo.config.ts'));
    });
  });

  it.effect('takes the configuration --config names before the one in the folder', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.json': JSON_CONFIG,
        'plugin/custom.ts': TS_CONFIG,
      });

      const found = yield* configPathIn(DEMO_TOOL, root, Option.some(path.join(root, 'plugin', 'custom.ts')));

      assert.strictEqual(found, path.join(root, 'plugin', 'custom.ts'));
    });
  });

  it.effect('reports a --config path that does not exist, naming it as the file to create', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const missing = path.join(root, 'demo.config.ts');

      const failure = yield* configPathIn(DEMO_TOOL, root, Option.some(missing)).pipe(Effect.flip);

      assert.deepStrictEqual(
        failure,
        ConfigNotFound.make({
          files: [missing],
          fix: `Create ${missing}, or give \`--config\` the path of an existing demo configuration.`,
          message: `The demo configuration ${missing} that \`--config\` names does not exist.`,
        }),
      );
    });
  });

  it.effect('reports a --config path it may not look at as missing, as `test -e` reads it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const hidden = path.join(root, 'demo.config.ts');

      const failure = yield* configPathIn(DEMO_TOOL, root, Option.some(hidden)).pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('exists', 'PermissionDenied')), Effect.flip);

      assert.deepStrictEqual(failure._tag, 'ConfigNotFound');
    });
  });

  it.effect('reports a folder whose configurations it may not look at as holding none', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const failure = yield* configPathIn(DEMO_TOOL, root, Option.none()).pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('exists', 'PermissionDenied')), Effect.flip);

      assert.deepStrictEqual(failure._tag, 'ConfigNotFound');
    });
  });

  it.effect('reports a --config path whose existence an I/O failure hides as unloadable, naming the failure', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const file = path.join(root, 'demo.config.ts');

      const failure = yield* configPathIn(DEMO_TOOL, root, Option.some(file)).pipe(Effect.provideService(FileSystem.FileSystem, failingFileSystem('exists', 'Unknown')), Effect.flip);

      // Compared field by field: two failures of one class compare equal whatever their fields hold.
      assert.deepStrictEqual(
        [failure._tag, failure.files, failure.fix, failure.message],
        [
          'ConfigUnloadable',
          [file],
          `Clear the Unknown failure the file system reported for ${file}, then run the tool again.`,
          `Whether ${file} exists could not be told: ${UNKNOWN_EXISTS.message}.`,
        ],
      );
    });
  });

  it.effect("reports a folder without a configuration with the tool's own fix", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* temporaryDirectory();
      const candidates = [path.join(root, 'demo.config.ts'), path.join(root, 'demo.config.json')];

      const failure = yield* configPathIn(DEMO_TOOL, root, Option.none()).pipe(Effect.flip);

      assert.deepStrictEqual(
        failure,
        ConfigNotFound.make({
          files: candidates,
          fix: `Create ${candidates[0]} or ${candidates[1]}.`,
          message: `No demo configuration was found in ${root}, the folder demo-kit searched: it holds neither demo.config.ts nor demo.config.json.`,
        }),
      );
    });
  });

  it.effect('refuses a folder that holds both configurations', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.json': JSON_CONFIG,
        'demo.config.ts': TS_CONFIG,
      });

      const failure = yield* configPathIn(DEMO_TOOL, root, Option.none()).pipe(Effect.flip);

      assert.deepStrictEqual(
        failure,
        ConfigInvalid.make({
          files: [path.join(root, 'demo.config.ts'), path.join(root, 'demo.config.json')],
          fix: 'Remove one of them.',
          message: `${root} holds both demo.config.ts and demo.config.json, and demo-kit cannot tell which one to use.`,
        }),
      );
    });
  });
});
