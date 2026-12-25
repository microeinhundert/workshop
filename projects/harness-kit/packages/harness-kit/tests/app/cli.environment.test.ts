import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinOn, type SimulatedEnvironment } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';

/**
 * Windows, which the kit does not run on, with a Node it would run on.
 */
const WINDOWS: SimulatedEnvironment = {
  node: '26.13.1',
  platform: 'win32',
};

/**
 * Linux, which the kit runs on, with a Node too old for it.
 */
const OLD_NODE: SimulatedEnvironment = {
  node: '18.19.0',
  platform: 'linux',
};

/**
 * macOS with the oldest Node the kit runs on.
 */
const OLDEST_SUPPORTED: SimulatedEnvironment = {
  node: '26.0.0',
  platform: 'darwin',
};

/**
 * What the bin says on Windows.
 */
const ON_WINDOWS = 'harness-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found win32 with Node.js 26.13.1.\n';

/**
 * What the bin says on a Node too old for it, with how to get the right one: a session's person quits and reopens the
 * app, whose hooks run on the Node it found as it started.
 */
const ON_OLD_NODE =
  'harness-kit cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found linux with Node.js 18.19.0. To fix it, quit the app that ran this command and open it again, or start the app or the command from a shell whose `node -v` says 26 or newer.\n';

/**
 * A project with a JSON configuration that guards Bash, synced or not.
 */
const guardedProject = configProject({
  'harness.config.json': {
    policies: [
      {
        id: 'stamped',
        options: {
          glob: 'db/*.rb',
          nameRegex: '^([0-9]{14})_',
        },
        use: 'new-file',
      },
    ],
  },
});

/**
 * Runs a hook of the given event with its payload in a fresh project, in the given environment.
 */
const hookOn = Effect.fn('hookOn')(function* (environment: SimulatedEnvironment, event: HookEvent) {
  const root = yield* guardedProject;

  return yield* runBundledBinOn(environment)(root, ['hook', event], hookPayload(event));
});

layer(NodeServices.layer)('Bundled bin in an unsupported environment', (it) => {
  it.effect('never blocks a tool call on Windows: it exits 1, a broken hook, saying what it needs and what it found', () => {
    return Effect.gen(function* () {
      const run = yield* hookOn(WINDOWS, 'PreToolUse');

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [1, '', ON_WINDOWS]);
    });
  });

  it.effect('never blocks a prompt on a Node older than the one it needs, saying what it needs and what it found', () => {
    return Effect.gen(function* () {
      const run = yield* hookOn(OLD_NODE, 'UserPromptSubmit');

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [1, '', ON_OLD_NODE]);
    });
  });

  it.effect('shows a session start the same message as a notice and never blocks it', () => {
    return Effect.gen(function* () {
      const run = yield* hookOn(OLD_NODE, 'SessionStart');

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, ON_OLD_NODE, '']);
    });
  });

  it.effect('never blocks a stop on it, and keeps the message on standard error', () => {
    return Effect.gen(function* () {
      const stop = yield* hookOn(WINDOWS, 'Stop');
      const subagentStop = yield* hookOn(WINDOWS, 'SubagentStop');

      assert.deepStrictEqual(
        [
          [stop.exitCode, stop.stdout, stop.stderr],
          [subagentStop.exitCode, subagentStop.stdout, subagentStop.stderr],
        ],
        [
          [1, '', ON_WINDOWS],
          [1, '', ON_WINDOWS],
        ],
      );
    });
  });

  it.effect('fails config check and settings sync with the same message before doing any work', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* guardedProject;

      const check = yield* runBundledBinOn(OLD_NODE)(root, ['config', 'check'], Effect.succeed(''));
      const sync = yield* runBundledBinOn(WINDOWS)(root, ['settings', 'sync'], Effect.succeed(''));
      const settingsCheck = yield* runBundledBinOn(WINDOWS)(root, ['settings', 'check'], Effect.succeed(''));
      const written = yield* fileSystem.exists(path.join(root, '.claude', 'settings.json'));

      assert.deepStrictEqual(
        [[check.exitCode, check.stdout, check.stderr], [sync.exitCode, sync.stdout, sync.stderr], [settingsCheck.exitCode, settingsCheck.stdout, settingsCheck.stderr], written],
        [[2, '', ON_OLD_NODE], [2, '', ON_WINDOWS], [2, '', ON_WINDOWS], false],
      );
    });
  });

  it.effect('answers as usual on the oldest Node it supports on macOS', () => {
    return Effect.gen(function* () {
      const run = yield* hookOn(OLDEST_SUPPORTED, 'PreToolUse');

      assert.deepStrictEqual([run.exitCode, run.stderr], [0, '']);
    });
  });
});
