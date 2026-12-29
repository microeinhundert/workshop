import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { hookCommand, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { harnessKitIn, hooksIn } from '#tests/helpers/settings-project.ts';

/**
 * A configuration with a linter and a command at a stop, which also hold subagents of the given types.
 */
const stopChecksConfig = (subagentTypes: readonly string[]) => {
  return {
    policies: [
      {
        id: 'lint',
        options: {
          linters: [
            {
              preset: 'eslint',
            },
          ],
          subagentTypes,
        },
        use: 'lint-on-stop',
      },
      {
        id: 'typecheck',
        options: {
          run: 'npm run typecheck',
          subagentTypes,
        },
        use: 'stop-command',
      },
    ],
  };
};

layer(SESSION_STATE_LAYER)('Settings command with stop checks', (it) => {
  it.effect('writes an entry for the end of a subagent only where a stop check names the subagent types it also holds', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.json': stopChecksConfig([]),
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      const mainOnly = yield* hooksIn(root, '.claude/settings.json');

      yield* writeFiles(root, {
        'harness.config.json': stopChecksConfig(['builder']),
      });
      yield* harnessKitIn(root, ['settings', 'sync']);
      const hooks = yield* hooksIn(root, '.claude/settings.json');

      assert.isUndefined(mainOnly.SubagentStop);
      assert.deepStrictEqual(hooks, {
        ...mainOnly,
        SubagentStop: [
          {
            hooks: [
              {
                command: hookCommand(PROJECT_TARGET, 'SubagentStop'),
                timeout: 310,
                type: 'command',
              },
            ],
          },
        ],
      });
    });
  });
});
