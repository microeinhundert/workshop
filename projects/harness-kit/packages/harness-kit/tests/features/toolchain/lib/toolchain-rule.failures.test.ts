import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, FileSystem, Option, Path, type Schema } from 'effect';
import { TestClock } from 'effect/testing';

import { TOOLCHAIN_CONSTRUCTOR } from '#src/features/toolchain/lib/toolchain-constructor.ts';
import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainPrompt, toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin a tracker CLI to 1.4.8 and give the check the given deadline.
 */
const trackerPin = (deadlineMillis: number): Schema.Json => {
  return {
    deadlineMillis,
    pins: [
      {
        expect: '1.4.8',
        name: 'tracker-cli',
        versionCommand: ['tracker-cli', '--version'],
      },
    ],
  };
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR when the check cannot finish', (it) => {
  it.effect('a version command that outlasts the deadline leaves the toolchain unchecked and says why', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const cwd = yield* repository(Option.none());

      const tools = yield* temporaryDirectory({
        'tracker-cli': '#!/bin/sh\nexec sleep 5\n',
      });

      yield* fileSystem.chmod(path.join(tools, 'tracker-cli'), 0o755);

      const session = yield* forkUntilSleeping(
        toolchainStart(trackerPin(200), {
          cwd,
          tools: `${tools}:/usr/bin:/bin`,
        }),
        Duration.millis(200),
      );

      yield* TestClock.adjust(Duration.millis(200));
      const context = yield* Fiber.join(session);

      assert.include(context, 'was not checked: the check took longer than 200ms. Check the required tools and pinned versions by hand.');
    });
  });

  it.effect('a mismatch that cannot be recorded says so, and refuses no prompt', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const cwd = yield* repository(Option.none());
      const elsewhere = yield* temporaryDirectory();

      const tools = yield* toolFolder({
        'tracker-cli': '1.5.0',
      });

      yield* fileSystem.symlink(elsewhere, path.join(cwd, '.git', 'harness-kit'));

      const context = yield* toolchainStart(trackerPin(6000), {
        cwd,
        tools,
      });

      assert.include(context, 'A mismatch of a pinned tool could not be recorded, so prompts are not refused for it:');
    });
  });

  it.effect('finds a required tool named by its path, and skips empty folders of PATH', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        jq: '',
      });

      const context = yield* toolchainStart(
        {
          required: [
            {
              name: '/bin/sh',
            },
            {
              name: 'jq',
            },
            {
              name: '/nowhere/tool',
            },
          ],
        },
        {
          cwd,
          tools: `::${tools}`,
        },
      );

      assert.strictEqual(context, '`/nowhere/tool` is not installed: no program of that name is on PATH.');
    });
  });

  it.effect('a prompt gate that may not read the session state fails, which the open fail mode lets through', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const cwd = yield* repository(Option.none());
      const elsewhere = yield* temporaryDirectory();
      const tools = yield* toolFolder({});
      yield* fileSystem.symlink(elsewhere, path.join(cwd, '.git', 'harness-kit'));

      const failure = yield* Effect.flip(
        toolchainPrompt(trackerPin(6000), {
          cwd,
          tools,
        }),
      );

      assert.include(failure.message, path.join(cwd, '.git', 'harness-kit'));
    });
  });

  it('takes its Policy timeout from its deadline, leaving room to stop a command', () => {
    const timeout = TOOLCHAIN_CONSTRUCTOR.timeoutFor({
      deadlineMillis: 20_000,
    });

    assert.isTrue(Duration.isGreaterThan(timeout, Duration.seconds(20)));
  });
});
