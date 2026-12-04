import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { hookCommand, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { configProject, rewriteConfig } from '#tests/helpers/config-files.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, harnessKitIn, hooksIn } from '#tests/helpers/settings-project.ts';

layer(SESSION_STATE_LAYER)('Settings command with a hook runtime', (it) => {
  it.effect('runs the runtime the configuration names with hookRuntime, which the check compares against', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.json': {
          hookRuntime: '$HOME/node26/bin/node',
          policies: [],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);
      const written = yield* hooksIn(root, '.claude/settings.json');

      yield* rewriteConfig(root, {
        'harness.config.json': {
          hookRuntime: '/opt/node/bin/node',
          policies: [],
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      assert.deepNestedPropertyVal(
        written,
        'PostToolUse[0].hooks[0].command',
        hookCommand(
          {
            ...PROJECT_TARGET,
            runtime: '$HOME/node26/bin/node',
          },
          'PostToolUse',
        ),
      );
      assert.include(written.PostToolUse?.[0]?.hooks[0]?.command, '"$HOME/node26/bin/node" --min-semi-space-size=16');
      assert.include(message, 'has an entry of harness-kit that differs from the one the configuration needs');
    });
  });

  it.effect('a local configuration inherits the hookRuntime of the central one it extends', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'central/harness.config.json': {
          hookRuntime: '$HOME/node26/bin/node',
          policies: [],
        },
        'harness.config.json': {
          extend: './central/harness.config.json',
          policies: [],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      const written = yield* hooksIn(root, '.claude/settings.json');

      assert.include(written.PostToolUse?.[0]?.hooks[0]?.command, '"$HOME/node26/bin/node" --min-semi-space-size=16');
    });
  });
});
