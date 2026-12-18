import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { hookPayloadOf } from '#src/features/testing/lib/hook-payloads.ts';
import { bashIn } from '#tests/helpers/command-guards.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { runHookCommand } from '#tests/helpers/hook-shell.ts';

layer(NodeServices.layer)('Missing bin from a workspace folder in a shell', (it) => {
  it.effect('a project whose bin is not built names the install that names the project root, which works from a workspace folder (#1871)', () => {
    return Effect.gen(function* () {
      const project = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
        'packages/site/package.json': '{}\n',
      });

      const run = yield* runHookCommand(project, hookPayloadOf(bashIn('npm ci', `${project}/packages/site`)));

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, `harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix ${project}.\n`]);
    });
  });
});
