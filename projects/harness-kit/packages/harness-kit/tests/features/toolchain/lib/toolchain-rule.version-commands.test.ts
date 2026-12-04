import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, type Schema } from 'effect';

import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin a tracker CLI to 1.4.8 and read its version with each of the given programs, in order, each run
 * with `--version`.
 */
const commands = (...programs: readonly string[]): Schema.Json => {
  return {
    pins: [
      {
        expect: '1.4.8',
        name: 'tracker-cli',
        versionCommand: Array.map(programs, (program) => {
          return [program, '--version'];
        }),
      },
    ],
  };
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR with a list of version commands', (it) => {
  it.effect('tries the commands in order until one prints a version the pin can read', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-new': 'no version here',
        'tracker-old': '1.4.8',
      });

      const context = yield* toolchainStart(commands('tracker-new', 'tracker-old'), {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });

  it.effect('skips a command that exits with a failure, and one whose program is not installed', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-failing': {
          printed: '9.9.9',
          status: 1,
        },
        'tracker-old': '1.4.7',
      });

      const context = yield* toolchainStart(commands('tracker-missing', 'tracker-failing', 'tracker-old'), {
        cwd,
        tools,
      });

      assert.include(context, 'tracker-cli 1.4.7 is installed, but the harness configuration pins tracker-cli 1.4.8.');
    });
  });

  it.effect('takes the first command that reads, not the later ones', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-new': '1.4.8',
        'tracker-old': '0.0.1',
      });

      const context = yield* toolchainStart(commands('tracker-new', 'tracker-old'), {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });

  it.effect('names every command tried when none reads a version', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-failing': {
          printed: '1.4.8',
          status: 2,
        },
        'tracker-new': 'unknown build',
      });

      const context = yield* toolchainStart(commands('tracker-new', 'tracker-failing'), {
        cwd,
        tools,
      });

      assert.strictEqual(context, '`tracker-new --version`, `tracker-failing --version` printed no version, so the tracker-cli version check is skipped.');
    });
  });

  it.effect('adds nothing when none of the commands is installed', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());
      const tools = yield* toolFolder({});

      const context = yield* toolchainStart(commands('tracker-new', 'tracker-old'), {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });
});
