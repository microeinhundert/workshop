import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path, Record } from 'effect';
import { TestConsole } from 'effect/testing';

import { configProject } from '#tests/helpers/config-files.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, GUARD_CONFIG, harnessKitIn, hooksIn } from '#tests/helpers/settings-project.ts';

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command with --root', (it) => {
  it.effect('syncs and checks the settings of the folder --root names, with its configuration, from another project', () => {
    return Effect.gen(function* () {
      const root = yield* configProject({
        'harness.config.ts': GUARD_CONFIG,
      });

      const elsewhere = yield* temporaryDirectory();
      const path = yield* Path.Path;

      yield* harnessKitIn(elsewhere, ['settings', 'sync', '--root', root]);
      yield* harnessKitIn(elsewhere, ['settings', 'check', '--root', root]);

      const hooks = yield* hooksIn(root, '.claude/settings.json');
      const lines = yield* TestConsole.logLines;
      assert.sameMembers(Record.keys(hooks), ['PreToolUse', 'PostToolUse', 'Stop']);
      assert.include(String(lines), `${path.join(root, '.claude', 'settings.json')} matches the harness configuration ${path.join(root, 'harness.config.ts')}.`);
    });
  });

  it.effect('names the folder it searched and how to point elsewhere when it finds no configuration', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check']));

      assert.include(message, `No harness configuration was found in ${root}, the folder harness-kit searched: it holds neither harness.config.ts nor harness.config.json.`);
      assert.include(message, '`--root <folder>`');
    });
  });

  it.effect('refuses --root together with --plugin, which names its own folder', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const message = yield* failureMessage(harnessKitIn(root, ['settings', 'check', '--root', root, '--plugin', root]));

      assert.include(message, 'Give either `--root` or `--plugin`');
    });
  });
});
