import { assert, layer } from '@effect/vitest';
import { Effect, Option, type Schema } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainPrompt, toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin a tracker CLI to 1.4.8 and Node's major to `.nvmrc`.
 */
const PINS: Schema.Json = {
  pins: [
    {
      expect: '1.4.8',
      name: 'tracker-cli',
      versionCommand: ['tracker-cli', '--version'],
    },
    {
      expectFromFile: '.nvmrc',
      match: 'major',
      name: 'node',
      versionCommand: ['node', '-v'],
    },
  ],
};

/**
 * The options that pin Node alone.
 */
const NODE_PIN: Schema.Json = {
  pins: [
    {
      expectFromFile: '.nvmrc',
      match: 'major',
      name: 'node',
      versionCommand: ['node', '-v'],
    },
  ],
};

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR prompt gate', (it) => {
  it.effect('lets every prompt through while no mismatch was recorded', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v24.1.0',
        'tracker-cli': '1.4.8',
      });

      yield* toolchainStart(PINS, {
        cwd,
        tools,
      });

      const decision = yield* toolchainPrompt(PINS, {
        cwd,
        tools,
      });

      assert.strictEqual(decision._tag, 'Allow');
    });
  });

  it.effect('refuses every prompt of a session started on another version, naming the mismatch and the override', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v24.1.0',
        'tracker-cli': '1.5.0',
      });

      yield* toolchainStart(PINS, {
        cwd,
        tools,
      });

      const first = yield* toolchainPrompt(PINS, {
        cwd,
        tools,
      });

      const second = yield* toolchainPrompt(PINS, {
        cwd,
        tools,
      });

      assert.deepStrictEqual(
        first,
        DecisionSchema.cases.Deny.make({
          fix: 'Start a new session on the pinned version. If your shell sets the version up in its init file and the check misread it, start Claude Code with HARNESS_ALLOW_ENV_SKEW=1 to go on.',
          reason: 'tracker-cli 1.5.0 is installed, but the harness configuration pins tracker-cli 1.4.8. This session refuses every prompt: install tracker-cli 1.4.8, then start a new session.',
        }),
      );
      assert.deepStrictEqual(second, first);
    });
  });

  it.effect('a later start on the pinned version lifts the refusal', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const stale = yield* toolFolder({
        node: 'v20.9.0',
        'tracker-cli': '1.4.8',
      });

      const fixed = yield* toolFolder({
        node: 'v24.1.0',
        'tracker-cli': '1.4.8',
      });

      yield* toolchainStart(PINS, {
        cwd,
        tools: stale,
      });

      const refused = yield* toolchainPrompt(PINS, {
        cwd,
        tools: stale,
      });

      yield* toolchainStart(PINS, {
        cwd,
        tools: fixed,
      });

      const passed = yield* toolchainPrompt(PINS, {
        cwd,
        tools: fixed,
      });

      assert.strictEqual(refused._tag, 'Deny');
      assert.strictEqual(passed._tag, 'Allow');
    });
  });

  it.effect('refuses only the session that recorded the mismatch, and only for its own pins', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v24.1.0',
        'tracker-cli': '1.5.0',
      });

      yield* toolchainStart(PINS, {
        cwd,
        tools,
      });

      const otherSession = yield* toolchainPrompt(
        PINS,
        {
          cwd,
          tools,
        },
        'session-2',
      );

      const otherPins = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        tools,
      });

      assert.strictEqual(otherSession._tag, 'Allow');
      assert.strictEqual(otherPins._tag, 'Allow');
    });
  });

  it.effect('with the override variable set, names the mismatch, records nothing and lets prompts through', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const env = {
        HARNESS_ALLOW_ENV_SKEW: '1',
      };

      const context = yield* toolchainStart(NODE_PIN, {
        cwd,
        env,
        tools,
      });

      const overridden = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        env,
        tools,
      });

      const afterwards = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        tools,
      });

      assert.include(context, 'pins node 24. HARNESS_ALLOW_ENV_SKEW is set, so prompts go on.');
      assert.strictEqual(overridden._tag, 'Allow');
      assert.strictEqual(afterwards._tag, 'Allow');
    });
  });

  it.effect('a mismatch recorded before the override was set is let through once it is', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      yield* toolchainStart(NODE_PIN, {
        cwd,
        tools,
      });

      const overridden = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        env: {
          HARNESS_ALLOW_ENV_SKEW: '1',
        },
        tools,
      });

      const off = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        env: {
          HARNESS_ALLOW_ENV_SKEW: '0',
        },
        tools,
      });

      assert.strictEqual(overridden._tag, 'Allow');
      assert.strictEqual(off._tag, 'Deny');
    });
  });

  it.effect('a pin that does not block records nothing', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none(), {
        '.nvmrc': '24\n',
      });

      const tools = yield* toolFolder({
        node: 'v20.9.0',
      });

      const options: Schema.Json = {
        pins: [
          {
            blocking: false,
            expectFromFile: '.nvmrc',
            match: 'major',
            name: 'node',
            versionCommand: ['node', '-v'],
          },
        ],
      };

      yield* toolchainStart(options, {
        cwd,
        tools,
      });

      const decision = yield* toolchainPrompt(NODE_PIN, {
        cwd,
        tools,
      });

      assert.strictEqual(decision._tag, 'Allow');
    });
  });
});
