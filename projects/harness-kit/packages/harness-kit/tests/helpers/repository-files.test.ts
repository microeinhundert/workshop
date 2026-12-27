import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, FileSystem, Path } from 'effect';

import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { NO_PUSH_MODULES } from '#tests/helpers/config-modules.ts';
import { repositoryConfigProject, repositoryPath } from '#tests/helpers/repository-files.ts';

/**
 * The project of the repository's configuration, made as the suites make it where the variable that names a proposed
 * configuration holds the given folder, or is not set.
 */
const projectWhere = (variables: { readonly HARNESS_KIT_TEST_CONFIG?: string }) => {
  return Effect.provideService(repositoryConfigProject(), ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(variables));
};

layer(NodeServices.layer)('Repository files', (it) => {
  it.effect("holds the repository's own configuration", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const project = yield* projectWhere({});

      const ownConfig = yield* repositoryPath('harness.config.ts');

      const copied = yield* fileSystem.readFileString(path.join(project, 'harness.config.ts'));
      const own = yield* fileSystem.readFileString(ownConfig);

      assert.strictEqual(copied, own);
    });
  });

  it.effect('runs a hook under the proposed configuration of the folder HARNESS_KIT_TEST_CONFIG names, with the modules beside it', () => {
    return Effect.gen(function* () {
      const proposal = yield* temporaryDirectory(NO_PUSH_MODULES);

      const project = yield* projectWhere({
        HARNESS_KIT_TEST_CONFIG: proposal,
      });

      const push = yield* runBundledBinIn(project, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git push origin main')));

      assert.deepStrictEqual([push.exitCode, push.stderr], [2, 'Pushing is not allowed here.\nFix: Open a pull request instead.\n']);
    });
  });
});
