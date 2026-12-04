import { assert, layer } from '@effect/vitest';
import { Effect, Option, type Schema } from 'effect';

import { repository } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { toolchainPrompt, toolchainStart, toolFolder } from '#tests/helpers/toolchain-world.ts';

/**
 * The options that pin a tracker CLI to at least 1.4.8, with the given extra fields of the pin.
 */
const atLeast = (extra: { readonly [Name in string]: Schema.Json } = {}): Schema.Json => {
  return {
    pins: [
      {
        expect: '1.4.8',
        match: 'atLeast',
        name: 'tracker-cli',
        versionCommand: ['tracker-cli', '--version'],
        ...extra,
      },
    ],
  };
};

/**
 * A repository and the stand-in tracker CLI printing the given text, run through the start check; the context it adds.
 */
const startWith = Effect.fnUntraced(function* (options: Schema.Json, printed: string) {
  const cwd = yield* repository(Option.none());

  const tools = yield* toolFolder({
    'tracker-cli': printed,
  });

  return yield* toolchainStart(options, {
    cwd,
    tools,
  });
});

layer(SESSION_STATE_LAYER)('TOOLCHAIN_CONSTRUCTOR with match atLeast', (it) => {
  it.effect('refuses an older version and one of another major, as a mismatch of a blocking pin', () => {
    return Effect.gen(function* () {
      const older = yield* startWith(atLeast(), 'tracker-cli 1.4.7');
      const newerMajor = yield* startWith(atLeast(), 'tracker-cli 2.0.0');

      assert.strictEqual(older, 'tracker-cli 1.4.7 is installed, but the harness configuration pins tracker-cli 1.4.8. This session refuses every prompt: install tracker-cli 1.4.8, then start a new session.');
      assert.include(newerMajor, 'tracker-cli 2.0.0 is installed, but the harness configuration pins tracker-cli 1.4.8. This session refuses every prompt');
    });
  });

  it.effect('adds nothing for the pinned version itself', () => {
    return Effect.gen(function* () {
      const context = yield* startWith(atLeast(), 'tracker-cli 1.4.8');

      assert.strictEqual(context, '');
    });
  });

  it.effect('only notes a newer patch or minor of the same major, naming both versions, and refuses no prompt', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const patch = yield* toolFolder({
        'tracker-cli': '1.4.9',
      });

      const minor = yield* toolFolder({
        'tracker-cli': '1.5.0',
      });

      const patchNote = yield* toolchainStart(atLeast(), {
        cwd,
        tools: patch,
      });

      const minorNote = yield* toolchainStart(atLeast(), {
        cwd,
        tools: minor,
      });

      const gate = yield* toolchainPrompt(atLeast(), {
        cwd,
        tools: minor,
      });

      assert.strictEqual(patchNote, 'tracker-cli 1.4.9 is installed and the harness configuration pins tracker-cli 1.4.8: a newer version of the same major is accepted.');
      assert.include(minorNote, 'tracker-cli 1.5.0 is installed and the harness configuration pins tracker-cli 1.4.8');
      assert.strictEqual(gate._tag, 'Allow');
    });
  });

  it.effect('orders a prerelease below its release', () => {
    return Effect.gen(function* () {
      const text = yield* startWith(atLeast(), 'tracker-cli 1.4.8-rc.1');

      assert.include(text, 'tracker-cli 1.4.8-rc.1 is installed, but the harness configuration pins tracker-cli 1.4.8.');
    });
  });

  it.effect('names an older version of a pin that does not block without refusing prompts', () => {
    return Effect.gen(function* () {
      const cwd = yield* repository(Option.none());

      const tools = yield* toolFolder({
        'tracker-cli': '1.4.7',
      });

      const options = atLeast({
        blocking: false,
        hint: 'Run `tracker-cli upgrade`.',
      });

      const text = yield* toolchainStart(options, {
        cwd,
        tools,
      });

      const gate = yield* toolchainPrompt(options, {
        cwd,
        tools,
      });

      assert.strictEqual(text, 'tracker-cli 1.4.7 is installed, but the harness configuration pins tracker-cli 1.4.8. Run `tracker-cli upgrade`.');
      assert.strictEqual(gate._tag, 'Allow');
    });
  });
});
