import { assert, layer } from '@effect/vitest';
import { printedText, temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { CAPABLE_TRACKER, EXECUTABLE_MODE, fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { ghFailure, ghJson, scriptedGh } from '#tests/helpers/scripted-gh.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { failureMessage, harnessKitIn } from '#tests/helpers/settings-project.ts';

/**
 * A script that fails as an adapter whose CLI is missing.
 */
const MISSING_CLI = `echo 'tracker-cli: not installed' >&2; exit 2`;

/**
 * A project whose JSON configuration names a tracker adapter running the given script, and whose settings are synced.
 */
const projectWithTracker = Effect.fn('projectWithTracker')(function* (script: string) {
  const tracker = yield* fixtureExecutable(script);

  const root = yield* temporaryDirectory({
    'harness.config.json': {
      adapters: {
        tracker: {
          executable: tracker.executable,
        },
      },
      policies: [],
    },
  });

  yield* harnessKitIn(root, ['settings', 'sync']);

  return root;
});

/**
 * A project whose JSON configuration chooses the kit's GitHub forge, and whose settings are synced.
 */
const projectWithGitHubForge = Effect.fn('projectWithGitHubForge')(function* () {
  const root = yield* temporaryDirectory({
    'harness.config.json': {
      adapters: {
        forge: {
          options: {
            repository: 'acme/app',
          },
          use: 'github',
        },
      },
      policies: [],
    },
  });

  yield* harnessKitIn(root, ['settings', 'sync']);

  return root;
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Config command', (it) => {
  it.effect('passes a configuration that loads, whose adapters answer capabilities and whose settings hold its hook entries', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithTracker(CAPABLE_TRACKER);

      yield* harnessKitIn(root, ['config', 'check']);

      const lines = yield* TestConsole.logLines;
      const printed = printedText(lines);
      assert.include(printed, 'harness.config.json loads, with 1 Policy.');
      assert.include(printed, 'The adapter tracker supports count, search.');
      assert.include(printed, 'holds the hook entries and permission rules the configuration needs.');
    });
  });

  it.effect('prints the adapters in the order the configuration names them, also where the first answers last', () => {
    return Effect.gen(function* () {
      const forge = yield* fixtureExecutable(`sleep 0.3; ${CAPABLE_TRACKER}`);
      const tracker = yield* fixtureExecutable(CAPABLE_TRACKER);

      const root = yield* temporaryDirectory({
        'harness.config.json': {
          adapters: {
            forge: {
              executable: forge.executable,
            },
            tracker: {
              executable: tracker.executable,
            },
          },
          policies: [],
        },
      });

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['config', 'check']);

      const lines = yield* TestConsole.logLines;
      assert.include(printedText(lines), 'The adapter forge supports count, search.\nThe adapter tracker supports count, search.');
    });
  });

  it.effect('checks the configuration and settings of the folder --root names, from another project', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithTracker(CAPABLE_TRACKER);
      const elsewhere = yield* temporaryDirectory();

      yield* harnessKitIn(elsewhere, ['config', 'check', '--root', root]);

      const lines = yield* TestConsole.logLines;
      assert.include(printedText(lines), 'The adapter tracker supports count, search.');
    });
  });

  it.effect('names an adapter that does not answer capabilities, with its reason', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithTracker(MISSING_CLI);

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(message, 'The adapter tracker does not answer: ');
      assert.include(message, 'tracker-cli: not installed');
    });
  });

  it.effect('runs an adapter named relative to the configuration from its folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'bin/tracker': `#!/bin/sh\n${CAPABLE_TRACKER}\n`,
        'harness/harness.config.json': {
          adapters: {
            tracker: {
              executable: '../bin/tracker',
              timeoutMillis: 5000,
            },
          },
          policies: [],
        },
      });

      yield* fileSystem.chmod(path.join(root, 'bin', 'tracker'), EXECUTABLE_MODE);
      const config = path.join(root, 'harness', 'harness.config.json');
      yield* harnessKitIn(root, ['settings', 'sync', '--config', config]);
      yield* harnessKitIn(root, ['config', 'check', '--config', config]);

      const printed = yield* TestConsole.logLines;
      assert.include(printedText(printed), 'The adapter tracker supports count, search.');
    });
  });

  it.effect('runs the settings check: names the events whose hook entries are missing', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(message, 'PostToolUse has no entry of harness-kit, but Policies run for it');
      assert.include(message, 'Fix: run `harness-kit settings sync`');
    });
  });

  it.effect('fails a yarn-only project before checking anything, naming the package manager and the fix', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': {
          policies: [],
        },
        'package.json': {
          name: 'fixture',
        },
        'yarn.lock': '# yarn lockfile v1\n',
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));
      const printed = yield* TestConsole.logLines;

      assert.include(message, `The lockfile of ${root} names the package manager yarn, which harness-kit does not run under.\nFix: Use npm, pnpm or bun`);
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('names a configuration that does not decode, with its fix', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'harness.config.json': {
          adapters: {
            tracker: {},
          },
          policies: [],
        },
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(message, 'is invalid');
      assert.include(message, 'Fix: Correct');
    });
  });

  it.effect('checks a built-in adapter the configuration chooses by the account it is signed in as', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithGitHubForge();

      const gh = scriptedGh(() => {
        return ghJson({
          login: 'dev',
          name: 'Dev',
        });
      });

      yield* harnessKitIn(root, ['config', 'check']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, gh.spawner));

      const lines = yield* TestConsole.logLines;
      assert.include(printedText(lines), 'The adapter forge (github) supports capabilities, compare, pr_commits, pr_files, pr_get, pr_list, pr_threads, repo_get, whoami, signed in as Dev.');
    });
  });

  it.effect('names a built-in adapter that is not signed in, with its reason', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithGitHubForge();

      const gh = scriptedGh(() => {
        return ghFailure(4, 'To get started with GitHub CLI, please run:  gh auth login');
      });

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, gh.spawner)));

      assert.include(message, 'The adapter forge does not answer: gh whoami');
    });
  });
});
