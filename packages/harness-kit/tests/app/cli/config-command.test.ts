import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { inProject } from '#tests/helpers/config-files.ts';
import { fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A script that answers `capabilities` with two tracker operations.
 */
const CAPABLE = `printf '{"protocol":1,"output":{"operations":["count","search"]}}'`;

/**
 * A script that fails as an adapter whose CLI is missing.
 */
const MISSING_CLI = `echo 'tracker-cli: not installed' >&2; exit 2`;

/**
 * Read, write and execute for the owner.
 */
const EXECUTABLE_MODE = 0o700;

/**
 * The command line run in the project in the given folder, on the given arguments.
 */
const harnessKitIn = (root: string, args: readonly string[]) => {
  return runHarnessKit(args, Effect.succeed('')).pipe(inProject(root));
};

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
 * What the failed command line printed to standard error.
 */
const failureMessage = Effect.fn('failureMessage')(function* <Failure, Requirements>(run: Effect.Effect<void, Failure, Requirements>) {
  yield* Effect.flip(run);

  const lines = yield* TestConsole.errorLines;

  return String(lines);
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Config command', (it) => {
  it.effect('passes a configuration that loads, whose adapters answer capabilities and whose settings hold its hook entries', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithTracker(CAPABLE);

      yield* harnessKitIn(root, ['config', 'check']);

      const lines = yield* TestConsole.logLines;
      const printed = String(lines);
      assert.include(printed, 'harness.config.json loads, with 3 Policies.');
      assert.include(printed, 'The adapter tracker supports count, search.');
      assert.include(printed, 'holds the hook entries the configuration needs.');
    });
  });

  it.effect('names an adapter that does not answer capabilities, with its reason', () => {
    return Effect.gen(function* () {
      const root = yield* projectWithTracker(MISSING_CLI);

      const message = yield* failureMessage(harnessKitIn(root, ['config', 'check']));

      assert.include(message, 'The adapter tracker does not answer capabilities');
      assert.include(message, 'tracker-cli: not installed');
    });
  });

  it.effect('runs an adapter named relative to the configuration from its folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'bin/tracker': `#!/bin/sh\n${CAPABLE}\n`,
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
      assert.include(String(printed), 'The adapter tracker supports count, search.');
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
});
