import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect } from 'effect';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { freshBundledBin } from '#tests/helpers/bundled-bin.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { runHookCommand } from '#tests/helpers/hook-shell.ts';

/**
 * The repair the guards of a bin that is not built and of a configuration that does not load take from a workspace
 * folder, as a project's settings run them through `sh`: the install that names the project root, and no bare install
 * below it (#1871).
 */
layer(NodeServices.layer)('Install repair from a workspace folder in a shell', (it) => {
  it.effect('a project whose bin is not built refuses a bare install from a workspace folder, which installs that workspace alone, and lets through the install that names the project root from anywhere', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
        'packages/site/package.json': '{}\n',
      });

      const workspace = `${project}/packages/site`;

      const calls = [
        bashIn('npm ci', workspace),
        bashIn(`npm ci --prefix ${project}`, workspace),
        bashIn('npm ci --prefix ../..', workspace),
        bashIn(`npm ci --prefix ${project}`, project),
        bashIn('npm ci', project),
        bashIn(`npm ci --prefix ${workspace}`, workspace),
        bashIn('npm ci --prefix /elsewhere', workspace),
        bashIn(`npm ci --prefix ${project} && touch marker`, workspace),
      ];

      const runs = yield* Effect.forEach(
        calls,
        (call) => {
          return runHookCommand(project, hookPayloadOf(call));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        Array.map(runs, (run) => {
          return run.exitCode;
        }),
        [2, 0, 0, 0, 0, 2, 2, 2],
      );

      assert.strictEqual(
        runs[0]?.stderr,
        `harness-kit is not built, so its guards cannot judge this call, which is blocked: run npm ci --prefix ${project} (or npm run build -w @microeinhundert/harness-kit) alone, with no cd, &&, pipe or redirection: it installs the whole project from any folder, while a bare npm ci in a workspace folder may install that workspace alone and remove the kit. The Read, Grep and Glob tools still work. If an install or a build is running (in this checkout, by another agent too), it is the cause: wait for it to finish and retry, and this call will pass once the bin is back.\n`,
      );
    });
  });

  it.effect('a project whose bin is built but cannot load its configuration refuses a bare install from a workspace folder and lets through the install that names the project root', () => {
    return Effect.gen(function* () {
      yield* freshBundledBin;

      const project = yield* configProject({
        'harness.config.ts': "throw new Error('written for another version of the kit');\n",
        'packages/site/package.json': '{}\n',
      });

      const workspace = `${project}/packages/site`;
      const bare = yield* runHookCommand(project, hookPayloadOf(bashIn('npm ci', workspace)));
      const rooted = yield* runHookCommand(project, hookPayloadOf(bashIn(`npm ci --prefix ${project}`, workspace)));
      const relative = yield* runHookCommand(project, hookPayloadOf(bashIn('npm ci --prefix ../..', workspace)));
      const elsewhere = yield* runHookCommand(project, hookPayloadOf(bashIn(`npm ci --prefix ${workspace}`, workspace)));

      assert.deepStrictEqual([bare.exitCode, rooted.exitCode, relative.exitCode, elsewhere.exitCode], [2, 0, 0, 2]);
      assert.include(bare.stderr, `\`npm ci --prefix ${project}\``);
    });
  });
});
