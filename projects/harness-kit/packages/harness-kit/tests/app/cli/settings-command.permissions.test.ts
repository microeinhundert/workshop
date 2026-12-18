import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit';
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
      const printed = globalThis.String(lines);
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
});
