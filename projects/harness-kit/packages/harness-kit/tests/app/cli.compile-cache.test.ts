import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { BUNDLE_COMPILE_CACHE, copiedBundle, runBundleCopyIn } from '#tests/helpers/bundled-bin.ts';

/**
 * The folder Node keeps its compile cache in, inside the temporary folder, where neither the bin nor
 * `NODE_COMPILE_CACHE` names one.
 */
const NODE_DEFAULT_CACHE = 'node-compile-cache';

/**
 * An installed copy of the kit, a project it answers a hook in and an empty temporary folder for the run, each removed
 * with the scope.
 */
const installedKit = Effect.gen(function* () {
  const kit = yield* temporaryDirectory();
  const bin = yield* copiedBundle(kit);

  const project = yield* temporaryDirectory({
    'harness.config.json': {
      policies: [],
    },
  });

  const temporary = yield* temporaryDirectory();

  return {
    bin,
    kit,
    project,
    temporary,
  };
});

/**
 * Every entry below a folder, none where it does not exist.
 */
const entriesBelow = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  if (!(yield* fileSystem.exists(folder))) {
    return [];
  }

  return yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });
});

layer(NodeServices.layer)('Bundled bin compile cache', (it) => {
  it.effect("keeps its compile cache in node_modules/.cache of the installed kit's package, outside dist, and none in the temporary folder", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { bin, kit, project, temporary } = yield* installedKit;

      const run = yield* runBundleCopyIn(
        {
          bin,
          env: {
            NODE_COMPILE_CACHE: undefined,
            TMPDIR: temporary,
          },
          project,
        },
        ['hook', 'UserPromptSubmit'],
        hookPayload('UserPromptSubmit'),
      );

      const cached = yield* entriesBelow(path.join(kit, ...BUNDLE_COMPILE_CACHE));
      const temporaryEntries = yield* entriesBelow(temporary);

      assert.strictEqual(run.exitCode, 0);
      assert.isNotEmpty(cached);
      assert.notInclude(temporaryEntries, NODE_DEFAULT_CACHE);
    });
  });

  it.effect('writes its compile cache only to the folder NODE_COMPILE_CACHE names, as the tests point it at their own', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { bin, kit, project, temporary } = yield* installedKit;
      const named = yield* temporaryDirectory();

      const run = yield* runBundleCopyIn(
        {
          bin,
          env: {
            NODE_COMPILE_CACHE: named,
            TMPDIR: temporary,
          },
          project,
        },
        ['hook', 'UserPromptSubmit'],
        hookPayload('UserPromptSubmit'),
      );

      const cached = yield* entriesBelow(named);
      const besideBundle = yield* entriesBelow(path.join(kit, ...BUNDLE_COMPILE_CACHE));
      const temporaryEntries = yield* entriesBelow(temporary);

      assert.strictEqual(run.exitCode, 0);
      assert.isNotEmpty(cached);
      assert.deepStrictEqual(besideBundle, []);
      assert.notInclude(temporaryEntries, NODE_DEFAULT_CACHE);
    });
  });
});
