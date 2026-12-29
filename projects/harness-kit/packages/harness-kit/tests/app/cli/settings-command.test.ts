import { assert, layer } from '@effect/vitest';
import { printedText, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path, pipe, Record, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { hookCommand, pluginTarget, PROJECT_TARGET } from '#src/features/settings/model/hook-settings.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { FAILED_CALL_CONFIG } from '#tests/helpers/config-modules.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, GUARD_CONFIG, harnessKitIn, hooksIn, settingsIn } from '#tests/helpers/settings-project.ts';

/**
 * A hook entry of another tool, which every sync keeps.
 */
const FOREIGN_GROUP = {
  hooks: [
    {
      command: 'echo other',
      type: 'command',
    },
  ],
  matcher: 'Write',
};

/**
 * Removes an event's entries from a plugin's `hooks/hooks.json`.
 */
const dropEvent = Effect.fn('dropEvent')(function* (plugin: string, event: string) {
  const hooks = yield* hooksIn(plugin, 'hooks/hooks.json');

  yield* writeFiles(plugin, {
    'hooks/hooks.json': {
      hooks: Record.remove(hooks, event),
    },
  });
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command', (it) => {
  it.effect('writes the entry of a failed tool call for a Policy that runs on one, which the check then finds up to date', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': FAILED_CALL_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const hooks = yield* hooksIn(root, '.claude/settings.json');
      assert.deepStrictEqual(hooks.PostToolUseFailure, [
        {
          hooks: [
            {
              command: hookCommand(PROJECT_TARGET, 'PostToolUseFailure'),
              timeout: 11,
              type: 'command',
            },
          ],
          matcher: 'Bash',
        },
      ]);
    });
  });

  it.effect('writes an entry into .claude/settings.json for each event with an active Policy, keeping every other setting and entry', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          hooks: {
            PreToolUse: [FOREIGN_GROUP],
          },
          permissions: {
            allow: ['Bash(git status)'],
          },
        },
        'harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);

      const settings = yield* settingsIn(root, '.claude/settings.json');
      const hooks = settings.hooks ?? {};
      assert.deepStrictEqual(Record.keys(hooks), ['PreToolUse', 'PostToolUse', 'Stop']);
      assert.deepStrictEqual(hooks.PreToolUse, [
        FOREIGN_GROUP,
        {
          hooks: [
            {
              command: hookCommand(PROJECT_TARGET, 'PreToolUse'),
              timeout: 11,
              type: 'command',
            },
          ],
          matcher: 'Bash',
        },
      ]);
      assert.deepStrictEqual(settings.permissions, {
        allow: ['Bash(git status)'],
        deny: ['Edit(/harness.config.ts)', 'Edit(/.claude/settings.json)', 'Edit(/.claude/settings.local.json)', 'Edit(/.git/harness-kit/**)'],
      });
    });
  });

  it.effect('passes the check once synced, needing no entry for an event without an active Policy', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);
      yield* harnessKitIn(root, ['settings', 'sync']);

      const printed = yield* TestConsole.logLines;
      const hooks = yield* hooksIn(root, '.claude/settings.json');
      assert.include(printedText(printed), 'already has the settings');
      assert.notInclude(Record.keys(hooks), 'SessionStart');
    });
  });

  it.effect('names each event whose Policies have no entry in .claude/settings.json', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': GUARD_CONFIG,
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      assert.include(message, 'PreToolUse has no entry of harness-kit, but Policies run for it');
      assert.include(message, 'PostToolUse has no entry of harness-kit');
      assert.include(message, 'Stop has no entry of harness-kit');
      assert.include(message, 'Fix: run `harness-kit settings sync`');
    });
  });

  it.effect('names an entry of harness-kit for an event no Policy runs for, and one that differs', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          hooks: {
            PreToolUse: [
              {
                hooks: [
                  {
                    command: hookCommand(PROJECT_TARGET, 'PreToolUse'),
                    type: 'command',
                  },
                ],
              },
            ],
            UserPromptSubmit: [
              {
                hooks: [
                  {
                    command: hookCommand(PROJECT_TARGET, 'UserPromptSubmit'),
                    type: 'command',
                  },
                ],
              },
            ],
          },
        },
        'harness.config.ts': GUARD_CONFIG,
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      assert.include(message, 'UserPromptSubmit has an entry of harness-kit, but no Policy runs for it');
      assert.include(message, 'PreToolUse has an entry of harness-kit that differs from the one the configuration needs');
    });
  });

  it.effect('names an entry of harness-kit written without the Node options as one that differs', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          hooks: {
            PreToolUse: [
              {
                hooks: [
                  {
                    command: 'node "$CLAUDE_PROJECT_DIR/node_modules/@microeinhundert/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2',
                    type: 'command',
                  },
                ],
                matcher: 'Bash|Edit|MultiEdit|NotebookEdit|Write',
              },
            ],
          },
        },
        'harness.config.ts': GUARD_CONFIG,
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      assert.include(message, 'PreToolUse has an entry of harness-kit that differs from the one the configuration needs');
    });
  });

  it.effect('passes a configuration away from the project root with --config', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'harness/harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync', '--config', path.join(root, 'harness', 'harness.config.ts')]);

      const settings = yield* settingsIn(root, '.claude/settings.json');
      assert.deepNestedPropertyVal(settings, 'hooks.Stop[0].hooks[0].command', pipe(hookCommand(PROJECT_TARGET, 'Stop'), String.replace('hook Stop', 'hook Stop --config "$CLAUDE_PROJECT_DIR/harness/harness.config.ts"')));
    });
  });

  it.effect("writes a plugin's hooks/hooks.json whose entries pass the plugin's configuration", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'plugins/guard/harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync', '--plugin', path.join(root, 'plugins', 'guard')]);

      const settings = yield* settingsIn(root, 'plugins/guard/hooks/hooks.json');
      assert.deepNestedPropertyVal(settings, 'hooks.Stop[0].hooks[0].command', hookCommand(pluginTarget('harness.config.ts'), 'Stop'));
      assert.deepNestedPropertyVal(settings, 'hooks.PostToolUse[0].matcher', 'Bash|Edit|MultiEdit|NotebookEdit|Write');
    });
  });

  it.effect("names an event dropped from a plugin's hooks.json", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'plugins/guard/harness.config.ts': GUARD_CONFIG,
      });

      const plugin = path.join(root, 'plugins', 'guard');
      yield* harnessKitIn(root, ['settings', 'sync', '--plugin', plugin]);
      yield* dropEvent(plugin, 'Stop');

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check', '--plugin', plugin]));

      assert.include(message, `${path.join(plugin, 'hooks', 'hooks.json')} does not match`);
      assert.include(message, 'Stop has no entry of harness-kit');
    });
  });

  it.effect("checks each plugin's hooks.json on its own: one plugin's entries do not vouch for another's", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'plugins/first/harness.config.ts': GUARD_CONFIG,
        'plugins/second/harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync', '--plugin', path.join(root, 'plugins', 'first')]);

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check', '--plugin', path.join(root, 'plugins', 'second')]));

      assert.include(message, 'Stop has no entry of harness-kit');
    });
  });

  it.effect('refuses to sync with a broken configuration, naming its error and fix', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.json': {
          policies: 'none',
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'sync']));

      assert.include(message, 'is invalid');
      assert.include(message, 'Fix: Correct');
    });
  });

  it.effect('refuses a settings file that is not JSON, naming it', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': '{ not json',
        'harness.config.ts': GUARD_CONFIG,
      });

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'sync']));

      assert.include(message, 'settings.json cannot be used: it is not JSON');
    });
  });
});
