import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { NO_PUSH_CONFIG } from '#tests/helpers/config-modules.ts';
import { runHookCommand } from '#tests/helpers/hook-shell.ts';

/**
 * The install check a project's settings run at a session start through `sh`, before the kit (#1871).
 */
layer(NodeServices.layer)('Install check in a shell', (it) => {
  it.effect('a session start names a stale install and the install that repairs it, and stops there, while an install that matches its lockfile goes on to the kit', () => {
    return Effect.gen(function* () {
      const lockfile = {
        lockfileVersion: 3,
        packages: {
          '': {
            name: 'fixture',
          },
          'node_modules/@acme/workspaces': {
            link: true,
            resolved: 'packages/workspaces',
          },
          'node_modules/@img/sharp-darwin-arm64': {
            optional: true,
            version: '0.34.0',
          },
          'node_modules/left-pad': {
            resolved: 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz',
            version: '1.3.0',
          },
          'packages/workspaces': {
            version: '1.0.0',
          },
        },
      };

      const installed = {
        'node_modules/@acme/workspaces': {
          link: true,
          resolved: 'packages/workspaces',
        },
        'node_modules/left-pad': {
          resolved: 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz',
          version: '1.3.0',
        },
        'packages/workspaces': {
          version: '0.9.0',
        },
      };

      const stale = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
        'node_modules/.package-lock.json': {
          lockfileVersion: 3,
          packages: {
            'node_modules/left-pad': {
              resolved: 'https://registry.npmjs.org/left-pad/-/left-pad-1.2.0.tgz',
              version: '1.2.0',
            },
            'node_modules/right-pad': {
              version: '1.0.0',
            },
          },
        },
        'package-lock.json': lockfile,
      });

      const fresh = yield* temporaryDirectory({
        'harness.config.ts': NO_PUSH_CONFIG,
        'node_modules/.package-lock.json': {
          lockfileVersion: 3,
          packages: installed,
        },
        'package-lock.json': lockfile,
      });

      const staleRun = yield* runHookCommand(stale, hookPayload('SessionStart'), 'SessionStart');
      const freshRun = yield* runHookCommand(fresh, hookPayload('SessionStart'), 'SessionStart');

      assert.deepStrictEqual(
        [staleRun.exitCode, staleRun.stdout, freshRun.exitCode, freshRun.stdout],
        [
          0,
          `The installed dependencies do not match package-lock.json (3 packages missing or different, such as node_modules/@acme/workspaces, node_modules/left-pad, node_modules/right-pad), so commands and harness-kit may fail with Cannot find package: run npm ci --prefix ${stale} alone, from any folder, before anything else, once no other install or check runs in this checkout. harness-kit skipped its session-start checks.\n`,
          0,
          `harness-kit is not built, so its hooks do not run: install the dependencies with npm ci --prefix ${fresh}.\n`,
        ],
      );
    });
  });
});
