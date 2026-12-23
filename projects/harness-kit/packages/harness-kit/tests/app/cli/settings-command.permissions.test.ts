import { assert, layer } from '@effect/vitest';
import { printedText, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { configProject } from '#tests/helpers/config-files.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, harnessKitIn, settingsIn } from '#tests/helpers/settings-project.ts';

/**
 * The deny rules `settings sync` writes into every project's settings for the kit's own files, the configuration
 * being `harness.config.json` at the project's root.
 */
const PROTECTION = ['Edit(/harness.config.json)', 'Edit(/.claude/settings.json)', 'Edit(/.claude/settings.local.json)', 'Edit(/.git/harness-kit/**)'];

/**
 * A sandbox a configuration writes.
 */
const SANDBOX = {
  allowUnsandboxedCommands: false,
  enabled: true,
};

/**
 * A configuration with deny and ask rules and a sandbox.
 */
const PERMISSIONS_CONFIG = {
  permissions: {
    ask: ['Bash(git push*)'],
    deny: ['Bash(gh pr merge*)', 'Read(/.env)'],
  },
  policies: [],
  sandbox: SANDBOX,
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command permissions', (it) => {
  it.effect("writes the kit's protection rules, the configuration's deny and ask rules and its sandbox, keeping allow and every other key", () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          model: 'opus',
          permissions: {
            allow: ['Bash(npm test)'],
            defaultMode: 'acceptEdits',
          },
        },
        'harness.config.json': PERMISSIONS_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const settings = yield* settingsIn(root, '.claude/settings.json');

      assert.deepStrictEqual(
        [settings.permissions, settings.sandbox, settings.model],
        [
          {
            allow: ['Bash(npm test)'],
            ask: ['Bash(git push*)'],
            defaultMode: 'acceptEdits',
            deny: [...PROTECTION, 'Bash(gh pr merge*)', 'Read(/.env)'],
          },
          SANDBOX,
          'opus',
        ],
      );
    });
  });

  it.effect('drops a deny rule the configuration does not write and names it, which the check reported as drift first', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          permissions: {
            deny: [...PROTECTION, 'Bash(rm -rf*)'],
          },
        },
        'harness.config.json': {
          policies: [],
        },
      });

      const drift = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      yield* harnessKitIn(root, ['settings', 'sync']);

      const lines = yield* TestConsole.logLines;
      const printed = printedText(lines);
      const settings = yield* settingsIn(root, '.claude/settings.json');

      assert.include(drift, 'permissions.deny has Bash(rm -rf*), which the configuration does not write');
      assert.include(printed, '- deny: Bash(rm -rf*)');
      assert.include(printed, 'add it to `permissions` of');
      assert.deepStrictEqual(settings.permissions?.deny, PROTECTION);
    });
  });

  it.effect('reports a missing rule and a changed sandbox as drift', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          permissions: {
            deny: PROTECTION,
          },
          sandbox: {
            enabled: false,
          },
        },
        'harness.config.json': PERMISSIONS_CONFIG,
      });

      const drift = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      assert.include(drift, 'permissions.deny lacks Bash(gh pr merge*), which the configuration writes');
      assert.include(drift, 'permissions.ask lacks Bash(git push*), which the configuration writes');
      assert.include(drift, 'sandbox differs from the one the configuration writes');
    });
  });

  it.effect('leaves a sandbox the configuration does not write as the file has it', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        '.claude/settings.json': {
          sandbox: SANDBOX,
        },
        'harness.config.json': {
          policies: [],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const settings = yield* settingsIn(root, '.claude/settings.json');

      assert.deepStrictEqual(settings.sandbox, SANDBOX);
    });
  });

  it.effect('protects a configuration --config names outside the project by its absolute path', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'project/.keep': '',
      });

      yield* writeFiles(root, {
        'shared/harness.config.json': {
          policies: [],
        },
      });

      const config = path.join(root, 'shared', 'harness.config.json');
      const project = path.join(root, 'project');

      yield* harnessKitIn(project, ['settings', 'sync', '--root', project, '--config', config]);

      const settings = yield* settingsIn(project, '.claude/settings.json');

      assert.include(settings.permissions?.deny ?? [], `Edit(/${config})`);
    });
  });

  it.effect("writes no permission rules into a plugin's hooks/hooks.json", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* configProject({
        'plugins/guard/harness.config.json': PERMISSIONS_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync', '--plugin', path.join(root, 'plugins', 'guard')]);

      const hooks = yield* settingsIn(root, 'plugins/guard/hooks/hooks.json');

      assert.deepStrictEqual([hooks.permissions, hooks.sandbox], [undefined, undefined]);
    });
  });

  it.effect("names each key of a plugin's configuration that only a project's settings hold, at a sync and a config check", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const plugin = 'plugins/guard';

      const root = yield* configProject({
        [`${plugin}/harness.config.json`]: {
          ...PERMISSIONS_CONFIG,
          policies: [
            {
              id: 'team-rules',
              options: {
                sources: [
                  {
                    from: 'rules',
                    scope: 'always',
                  },
                ],
              },
              use: 'rules',
            },
          ],
        },
        [`${plugin}/rules/style.md`]: 'Write short sentences.\n',
      });

      const flags = ['--plugin', path.join(root, plugin)];
      yield* harnessKitIn(root, ['settings', 'sync', ...flags]);
      const synced = yield* TestConsole.logLines;
      yield* harnessKitIn(root, ['config', 'check', ...flags]);
      const checked = yield* TestConsole.logLines;

      const notes = [
        "The configuration's permissions apply to a project's .claude/settings.json only, and a plugin's hooks/hooks.json holds none: put them into the configuration of each project that uses the plugin.",
        "The configuration's sandbox applies to a project's .claude/settings.json only, and a plugin's hooks/hooks.json holds none: put it into the configuration of each project that uses the plugin.",
        "The entry team-rules runs at a project's settings sync only, and a plugin has none: put it into the configuration of each project that uses the plugin.",
      ];

      assert.includeMembers([...synced], notes);
      assert.includeMembers([...checked], notes);
    });
  });

  it.effect('protects every file of the extend chain and every override allow file, each once', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const outside = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
        },
      });

      const central = path.join(outside, 'harness.config.json');

      const root = yield* configProject({
        'central/harness.config.json': {
          extend: central,
          policies: [
            {
              id: 'central-files',
              override: {
                allowFile: '~/.config/harness-kit/allow',
              },
              use: 'keep-awake',
            },
          ],
        },
        'harness.config.json': {
          extend: './central/harness.config.json',
          policies: [
            {
              id: 'local-files',
              override: {
                allowFile: '$CLAUDE_CONFIG_DIR/harness-kit/allow',
              },
              use: 'keep-awake',
            },
            {
              id: 'pinned-files',
              override: {
                allowFile: '/etc/harness-kit/allow',
              },
              use: 'keep-awake',
            },
            {
              id: 'home-files',
              override: {
                allowFile: 'allow',
              },
              use: 'keep-awake',
            },
            {
              id: 'more-files',
              override: {
                allowFile: '~/.config/harness-kit/allow',
              },
              use: 'keep-awake',
            },
          ],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);

      const settings = yield* settingsIn(root, '.claude/settings.json');

      assert.deepStrictEqual(settings.permissions?.deny, [...PROTECTION, 'Edit(/central/harness.config.json)', `Edit(/${central})`, 'Edit(~/.config/harness-kit/allow)', 'Edit(~/.claude/harness-kit/allow)', 'Edit(//etc/harness-kit/allow)', 'Edit(~/allow)']);
    });
  });
});
