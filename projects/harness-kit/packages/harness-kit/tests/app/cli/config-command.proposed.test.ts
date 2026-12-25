import { assert, layer } from '@effect/vitest';
import { type FileTree, printedText, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Path, pipe, String } from 'effect';
import { TestConsole } from 'effect/testing';

import { CAPABLE_TRACKER, EXECUTABLE_MODE } from '#tests/helpers/fixture-executables.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, harnessKitIn } from '#tests/helpers/settings-project.ts';

/**
 * A configuration with a permission rule of its own.
 */
const CONFIG = {
  permissions: {
    deny: ['Bash(git push --force*)'],
  },
  policies: [],
};

/**
 * The same configuration with one more permission rule.
 */
const CHANGED_CONFIG = {
  permissions: {
    deny: ['Bash(git push --force*)', 'Bash(npm publish*)'],
  },
  policies: [],
};

/**
 * A configuration that names each kind of file relative to its own folder: the one it extends, its rules and the
 * executable of its tracker.
 */
const EXTENDING_CONFIG = {
  adapters: {
    tracker: {
      executable: './bin/tracker',
    },
  },
  extend: './central.json',
  policies: [
    {
      id: 'rules',
      options: {
        sources: [
          {
            from: './rules',
            scope: 'always',
          },
        ],
      },
      use: 'rules',
    },
  ],
};

/**
 * {@link CONFIG} as a module.
 */
const CONFIG_MODULE = "export default { permissions: { deny: ['Bash(git push --force*)'] }, policies: [] };\n";

/**
 * A configuration that extends the project's own, as one plus a change of it might be written.
 */
const SELF_EXTENDING_CONFIG = {
  extend: './harness.config.json',
  policies: [],
};

/**
 * {@link SELF_EXTENDING_CONFIG} as a module.
 */
const SELF_EXTENDING_MODULE = "export default { extend: './harness.config.json', policies: [] };\n";

/**
 * The way a check fails on {@link CHANGED_CONFIG} against the settings {@link CONFIG} was synced into.
 */
const CHANGED_DRIFT = '- permissions.deny lacks Bash(npm publish*), which the configuration writes';

/**
 * What a check that passes prints last.
 */
const PASSED = 'holds the hook entries and permission rules the configuration needs.';

/**
 * The lines of a failure's message that name a way the settings differ.
 */
const driftLines = (message: string) => {
  return pipe(message, String.split('\n'), Array.filter(String.startsWith('- ')));
};

/**
 * A project holding the given files, its settings synced with the arguments its root gives.
 */
const syncedProject = Effect.fn('syncedProject')(function* (files: FileTree, args: (root: string) => readonly string[] = Function.constant([])) {
  const root = yield* temporaryDirectory(files);

  yield* harnessKitIn(root, ['settings', 'sync', ...args(root)]);

  return root;
});

/**
 * The path of a configuration that lies alone in a folder outside every project.
 */
const proposedConfig = Effect.fn('proposedConfig')(function* (config: FileTree[string], name: string = 'harness.config.json') {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    [name]: config,
  });

  return path.join(folder, name);
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Config command on a proposed configuration', (it) => {
  it.effect("passes a configuration equal to the project's that lies in another folder, and says where it counts as lying", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'harness.config.json': CONFIG,
      });

      const proposed = yield* proposedConfig(CONFIG);

      yield* harnessKitIn(root, ['config', 'check', '--config', proposed]);

      const lines = yield* TestConsole.logLines;
      const printed = printedText(lines);
      assert.include(printed, PASSED);
      assert.include(printed, `${proposed} is checked as if it were at ${path.join(root, 'harness.config.json')}, in place of the configuration the hooks run.`);
    });
  });

  it.effect('names only what a proposed configuration changes, and how to take it over', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'harness.config.json': CONFIG,
      });

      const proposed = yield* proposedConfig(CHANGED_CONFIG);

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', proposed]));

      assert.deepStrictEqual(driftLines(message), [CHANGED_DRIFT]);
      assert.include(message, `Fix: put ${proposed} at ${path.join(root, 'harness.config.json')}, run \`harness-kit settings sync\` with the same options but no \`--config\`, then commit the files.`);
    });
  });

  it.effect('stands in for the configuration the hook entries pass, where the project keeps it in a folder of its own', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject(
        {
          'harness/harness.config.json': CONFIG,
        },
        (folder) => {
          return ['--config', path.join(folder, 'harness', 'harness.config.json')];
        },
      );

      const same = yield* proposedConfig(CONFIG, 'proposal.json');
      const changed = yield* proposedConfig(CHANGED_CONFIG, 'proposal.json');

      yield* harnessKitIn(root, ['config', 'check', '--config', same]);

      const lines = yield* TestConsole.logLines;
      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', changed]));

      assert.include(printedText(lines), PASSED);
      assert.deepStrictEqual(driftLines(message), [CHANGED_DRIFT]);
    });
  });

  it.effect("stands in for a plugin's configuration, which its hook entries pass", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject(
        {
          'harness/harness.config.json': CONFIG,
        },
        (folder) => {
          return ['--plugin', folder, '--config', path.join(folder, 'harness', 'harness.config.json')];
        },
      );

      const proposed = yield* proposedConfig(CONFIG);

      yield* harnessKitIn(root, ['config', 'check', '--plugin', root, '--config', proposed]);

      const lines = yield* TestConsole.logLines;
      assert.include(printedText(lines), PASSED);
    });
  });

  it.effect('reads the paths a proposed configuration declares from the place it is proposed for', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'bin/tracker': `#!/bin/sh\n${CAPABLE_TRACKER}\n`,
        'central.json': CONFIG,
        'harness.config.json': EXTENDING_CONFIG,
        'rules/style.md': 'Write short sentences.\n',
      });

      yield* fileSystem.chmod(path.join(root, 'bin', 'tracker'), EXECUTABLE_MODE);
      const proposed = yield* proposedConfig(EXTENDING_CONFIG);

      yield* harnessKitIn(root, ['config', 'check', '--config', proposed]);

      const lines = yield* TestConsole.logLines;
      const warned = yield* TestConsole.errorLines;
      const printed = printedText(lines);
      assert.include(printed, 'The adapter tracker supports count, search.');
      assert.include(printed, PASSED);
      assert.deepStrictEqual(warned, []);
    });
  });

  it.effect('fails a configuration that was moved, since the hooks look for it in its old place', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'harness.config.json': CONFIG,
      });

      yield* fileSystem.rename(path.join(root, 'harness.config.json'), path.join(root, 'moved.json'));

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', path.join(root, 'moved.json')]));

      assert.include(driftLines(message), '- PostToolUse has an entry of harness-kit that differs from the one the configuration needs');
      assert.include(message, 'Fix: run `harness-kit settings sync` with the same options, then commit the file.');
    });
  });

  it.effect('names the rule of the configuration file that changes when a proposal is written in another format, and the file to remove', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'harness.config.json': CONFIG,
      });

      const proposed = yield* proposedConfig(CONFIG_MODULE, 'harness.config.ts');

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', proposed]));

      assert.deepStrictEqual(driftLines(message), ['- permissions.deny lacks Edit(/harness.config.ts), which the configuration writes', '- permissions.deny has Edit(/harness.config.json), which the configuration does not write']);
      assert.include(message, `Fix: put ${proposed} at ${path.join(root, 'harness.config.ts')}, remove ${path.join(root, 'harness.config.json')}, run \`harness-kit settings sync\` with the same options but no \`--config\`, then commit the files.`);
    });
  });

  it.effect('names the path a sync then passes, where a proposal in another format changes the one the hook entries pass', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject(
        {
          'harness/harness.config.json': CONFIG,
        },
        (folder) => {
          return ['--config', path.join(folder, 'harness', 'harness.config.json')];
        },
      );

      const proposed = yield* proposedConfig(CONFIG_MODULE, 'harness.config.ts');

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', proposed]));

      assert.include(message, `run \`harness-kit settings sync\` with the same options but \`--config ${path.join(root, 'harness', 'harness.config.ts')}\`, then commit the files.`);
    });
  });

  it.effect.each([
    {
      config: SELF_EXTENDING_CONFIG,
      name: 'harness.config.json',
    },
    {
      config: SELF_EXTENDING_MODULE,
      name: 'harness.config.ts',
    },
  ])('refuses a proposal that extends the configuration it replaces, written as $name', ({ config, name }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'harness.config.json': CONFIG,
      });

      const proposed = yield* proposedConfig(config, name);

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', proposed]));

      assert.include(message, `${proposed} is invalid: its \`extend\` chain comes back to ${path.join(root, 'harness.config.json')}, the configuration it is proposed to replace.`);
    });
  });

  it.effect('lets a configuration extend the one beside it that the hook entries pass, since both stay there', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject(
        {
          'harness/harness.config.json': CONFIG,
          'harness/harness.config.ts': SELF_EXTENDING_MODULE,
        },
        (folder) => {
          return ['--config', path.join(folder, 'harness', 'harness.config.json')];
        },
      );

      const extending = path.join(root, 'harness', 'harness.config.ts');

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', extending]));

      assert.include(message, `does not match the harness configuration ${extending}`);
      assert.include(message, 'Fix: run `harness-kit settings sync` with the same options, then commit the file.');
    });
  });

  it.effect('names the two configurations of a project that holds both, unless the one checked is among them', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* syncedProject({
        'harness.config.json': CONFIG,
      });

      yield* writeFiles(root, {
        'harness.config.ts': CONFIG_MODULE,
      });

      const proposed = yield* proposedConfig(CONFIG);

      yield* harnessKitIn(root, ['config', 'check', '--config', path.join(root, 'harness.config.json')]);

      const lines = yield* TestConsole.logLines;
      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check', '--config', proposed]));

      assert.include(printedText(lines), PASSED);
      assert.include(message, `${root} holds both harness.config.ts and harness.config.json`);
      assert.include(message, 'Fix: Remove one of them.');
    });
  });
});
