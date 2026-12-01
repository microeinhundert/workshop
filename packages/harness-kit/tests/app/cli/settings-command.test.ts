import { assert, layer } from '@effect/vitest';
import { unindent } from '@studio/effect-kit';
import { readJson, writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Path, pipe, Predicate, Record, Schema, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { hookCommand, pluginTarget, PROJECT_TARGET, SettingsFileSchema } from '#src/features/settings/model/hook-settings.ts';
import { configProject, inProject } from '#tests/helpers/config-files.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration with a Policy on Bash before a tool call and one on every stop; with the kit's own Policy on edits
 * after a tool call, a hook runs for three events.
 */
const GUARD_CONFIG = unindent`
  import { DecisionSchema, defineConfig } from '@studio/harness-kit';
  import { Duration, Effect } from '@studio/harness-kit/effect';

  const allow = () => Effect.succeed(DecisionSchema.cases.Allow.make({}));

  export default defineConfig({
    policies: [
      { events: ['PreToolUse'], failMode: 'closed', id: 'guard', run: allow, timeout: Duration.seconds(1), tools: ['Bash'] },
      { events: ['Stop'], failMode: 'open', id: 'stop-check', run: allow, timeout: Duration.seconds(1) },
    ],
  });
`;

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
 * The command line run as a hook of the project in the given folder, on the given arguments.
 */
const harnessKitIn = (root: string, args: readonly string[]) => {
  return runHarnessKit(args, Effect.succeed('')).pipe(inProject(root));
};

/**
 * What the failed command line printed to standard error.
 */
const failureMessage = Effect.fn('failureMessage')(function* <Failure, Requirements>(run: Effect.Effect<void, Failure, Requirements>) {
  yield* Effect.flip(run);

  const lines = yield* TestConsole.errorLines;

  return globalThis.String(lines);
});

/**
 * Reads a settings file's JSON.
 */
const decodeSettings = Schema.decodeUnknownEffect(SettingsFileSchema);

/**
 * The settings a file below the given folder holds.
 */
const settingsIn = Effect.fn('settingsIn')(function* (root: string, file: string) {
  const json = yield* readJson(root, file);

  return yield* decodeSettings(json);
});

/**
 * The entries of each event a settings file holds.
 */
const hooksIn = Effect.fn('hooksIn')(function* (root: string, file: string) {
  const settings = yield* settingsIn(root, file);

  return settings.hooks ?? {};
});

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

/**
 * The keys, in file order, of the object a settings file holds at the given steps (object keys and array indexes).
 */
const keysAt = Effect.fn('keysAt')(function* (root: string, file: string, steps: readonly (number | string)[]) {
  const json = yield* readJson(root, file);

  const found = Array.reduce(steps, json, (current: unknown, step) => {
    return Predicate.hasProperty(current, step) ? current[step] : undefined;
  });

  return Predicate.isObject(found) ? globalThis.Object.keys(found) : [];
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command', (it) => {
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
              type: 'command',
            },
          ],
          matcher: 'Bash|Edit|MultiEdit|NotebookEdit|Write',
        },
      ]);
      assert.deepStrictEqual(settings.permissions, {
        allow: ['Bash(git status)'],
      });
    });
  });

  it.effect('keeps the key order of .claude/settings.json and changes only the entries harness-kit owns', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          permissions: {
            allow: ['Bash(git status)'],
          },
          hooks: {
            Stop: [
              {
                hooks: [
                  {
                    type: 'command',
                    command: 'node "$CLAUDE_PROJECT_DIR/node_modules/@studio/harness-kit/dist/cli.mjs" hook Stop',
                  },
                ],
              },
            ],
            PreToolUse: [
              {
                matcher: 'Write',
                hooks: [
                  {
                    type: 'command',
                    command: 'echo other',
                    timeout: 5,
                  },
                ],
              },
            ],
          },
          env: {
            DEBUG: '1',
          },
        },
        'harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);

      const file = '.claude/settings.json';
      const topKeys = yield* keysAt(root, file, []);
      const eventKeys = yield* keysAt(root, file, ['hooks']);
      const foreignKeys = yield* keysAt(root, file, ['hooks', 'PreToolUse', 0]);
      const foreignHandlerKeys = yield* keysAt(root, file, ['hooks', 'PreToolUse', 0, 'hooks', 0]);
      const ownHandlerKeys = yield* keysAt(root, file, ['hooks', 'Stop', 0, 'hooks', 0]);
      const settings = yield* settingsIn(root, file);
      assert.deepStrictEqual(topKeys, ['permissions', 'hooks', 'env']);
      assert.deepStrictEqual(Array.take(eventKeys, 2), ['Stop', 'PreToolUse']);
      assert.deepStrictEqual(foreignKeys, ['matcher', 'hooks']);
      assert.deepStrictEqual(foreignHandlerKeys, ['type', 'command', 'timeout']);
      assert.deepStrictEqual(ownHandlerKeys, ['type', 'command']);
      assert.deepNestedPropertyVal(settings, 'hooks.Stop[0].hooks[0].command', hookCommand(PROJECT_TARGET, 'Stop'));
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
      assert.include(globalThis.String(printed), 'already has the hook entries');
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
                    command: 'node "$CLAUDE_PROJECT_DIR/node_modules/@studio/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2',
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

  it.effect("writes the git toplevel's .claude/settings.json when run from a subfolder", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        'apps/site/package.json': '{}',
        'harness.config.ts': GUARD_CONFIG,
      });

      yield* harnessKitIn(path.join(root, 'apps', 'site'), ['settings', 'sync']);

      const hooks = yield* hooksIn(root, '.claude/settings.json');
      const nested = yield* fileSystem.exists(path.join(root, 'apps', 'site', '.claude'));
      assert.sameMembers(Record.keys(hooks), ['PreToolUse', 'PostToolUse', 'Stop']);
      assert.isFalse(nested);
    });
  });

  it.effect("writes a nested worktree's own .claude/settings.json when run from a subfolder of it", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* configProject({
        '.git/HEAD': 'ref: refs/heads/main\n',
        '.git/worktrees/feature/HEAD': 'ref: refs/heads/feature\n',
        '.worktrees/feature/.git': 'gitdir: ../../.git/worktrees/feature\n',
        '.worktrees/feature/harness.config.ts': GUARD_CONFIG,
        '.worktrees/feature/src/index.ts': '',
      });

      const worktree = path.join(root, '.worktrees', 'feature');

      yield* harnessKitIn(path.join(worktree, 'src'), ['settings', 'sync']);

      const hooks = yield* hooksIn(worktree, '.claude/settings.json');
      const outer = yield* fileSystem.exists(path.join(root, '.claude'));
      assert.sameMembers(Record.keys(hooks), ['PreToolUse', 'PostToolUse', 'Stop']);
      assert.isFalse(outer);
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
