import { assert, layer } from '@effect/vitest';
import { Array, Effect, Function, Option, Result, type Schema } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { TOOLCHAIN_CONSTRUCTOR } from '#src/features/toolchain/lib/toolchain-constructor.ts';
import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin a tracker CLI to 1.4.8.
 */
const TRACKER_PIN: Schema.Json = {
  pins: [
    {
      expect: '1.4.8',
      name: 'tracker-cli',
      versionCommand: ['tracker-cli', '--version'],
    },
  ],
};

/**
 * The options that pin node to major 24, blocking, with a hint.
 */
const pinWithHint = (hint: string): Schema.Json => {
  return {
    pins: [
      {
        expect: '24',
        hint,
        match: 'major',
        name: 'node',
        versionCommand: ['node', '-v'],
      },
    ],
  };
};

/**
 * The message the options fail to decode with, empty when they decode.
 */
const decodingProblem = (options: Schema.Json): string => {
  return Result.match(TOOLCHAIN_CONSTRUCTOR.requireRule(options), {
    onFailure: (error) => {
      return error.message;
    },
    onSuccess: Function.constant(''),
  });
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named toolchain that fails open on session starts and prompts', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'toolchain';
      });

      const rule = yield* Effect.fromResult(TOOLCHAIN_CONSTRUCTOR.requireRule({}));

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );
      assert.deepStrictEqual(rule.events, ['SessionStart', 'UserPromptSubmit']);
    });
  });

  it.effect('names each missing required tool with its install hint, and nothing when all are installed', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const all = yield* toolFolder({
        gh: '',
        git: '',
        jq: '',
      });

      const some = yield* toolFolder({
        git: '',
      });

      const options: Schema.Json = {
        required: [
          {
            hint: 'brew install jq',
            name: 'jq',
          },
          {
            hint: 'brew install gh, then run gh auth login',
            name: 'gh',
          },
          {
            name: 'git',
          },
        ],
      };

      const healthy = yield* toolchainStart(options, {
        cwd,
        tools: all,
      });

      const missing = yield* toolchainStart(options, {
        cwd,
        tools: some,
      });

      assert.strictEqual(healthy, '');
      assert.strictEqual(missing, '`jq` is not installed: no program of that name is on PATH. Install it: brew install jq\n\n`gh` is not installed: no program of that name is on PATH. Install it: brew install gh, then run gh auth login');
    });
  });

  it.effect('a tool on the pinned version adds nothing', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-cli': 'tracker-cli 1.4.8',
      });

      const context = yield* toolchainStart(TRACKER_PIN, {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });

  it.effect('names another version of a pinned tool at the session start', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-cli': 'tracker-cli 1.5.0',
      });

      const context = yield* toolchainStart(TRACKER_PIN, {
        cwd,
        tools,
      });

      assert.strictEqual(context, 'tracker-cli 1.5.0 is installed, but the harness configuration pins tracker-cli 1.4.8. This session refuses every prompt: install tracker-cli 1.4.8, then start a new session.');
    });
  });

  it.effect('a blocking pin names its hint once punctuated, whether or not the hint ends in a full stop', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const bare = yield* toolchainStart(pinWithHint('run `nvm use`'), {
        cwd,
        tools,
      });

      const stopped = yield* toolchainStart(pinWithHint('run `nvm use`.'), {
        cwd,
        tools,
      });

      const expected = 'node 20.9.0 is installed, but the harness configuration pins node 24. This session refuses every prompt: run `nvm use`, then start a new session.';

      assert.strictEqual(bare, expected);
      assert.strictEqual(stopped, expected);
    });
  });

  it.effect('a tool that prints no version is skipped with a line saying so', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-cli': 'unknown build',
      });

      const context = yield* toolchainStart(TRACKER_PIN, {
        cwd,
        tools,
      });

      assert.strictEqual(context, '`tracker-cli --version` printed no version, so the tracker-cli version check is skipped.');
    });
  });

  it.effect('a pinned tool that is not installed adds nothing', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());
      const tools = yield* toolFolder({});

      const context = yield* toolchainStart(TRACKER_PIN, {
        cwd,
        tools,
      });

      assert.strictEqual(context, '');
    });
  });

  it('refuses a pin with both or neither of expect and expectFromFile', () => {
    const both = decodingProblem({
      pins: [
        {
          expect: '1.0.0',
          expectFromFile: '.tool',
          name: 'tool',
          versionCommand: ['tool'],
        },
      ],
    });

    const neither = decodingProblem({
      pins: [
        {
          name: 'tool',
          versionCommand: ['tool'],
        },
      ],
    });

    const one = decodingProblem({
      pins: [
        {
          expect: '1.0.0',
          name: 'tool',
          versionCommand: ['tool'],
        },
      ],
    });

    assert.include(both, 'a pin names the version it expects with exactly one of expect and expectFromFile');
    assert.include(neither, 'a pin names the version it expects with exactly one of expect and expectFromFile');
    assert.strictEqual(one, '');
  });
});
