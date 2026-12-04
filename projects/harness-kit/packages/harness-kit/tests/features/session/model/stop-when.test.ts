import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Option, type Schema, Struct } from 'effect';

import { clonedRepository, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { handOffRule, stopWith } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText } from '#tests/helpers/stop-answers.ts';
import { callsIn, checkAnswer, DATED_TRANSCRIPT, optionsFor, toolsWith } from '#tests/helpers/stop-command-world.ts';

/**
 * The files a clone gets before the stop: a changed file or none.
 */
type Files = { readonly [Name in string]: string };

/**
 * The options of a check, as a configuration writes them.
 */
type Options = { readonly [Name in string]: Schema.Json };

/**
 * The references check's answer, with the given options, to a stop of a session with no Touch whose final reply holds a
 * bare `#12`, in a clone where the given files changed.
 */
const referencesAnswer = Effect.fnUntraced(function* (options: Options, files: Files) {
  const { root } = yield* clonedRepository();
  yield* writeFiles(root, files);
  const stop = yield* stopWith(root, '', Option.some('Fixed in #12.'));
  const rule = yield* handOffRule('references', options);

  return yield* rule.run(stop).pipe(placedAt(root));
});

/**
 * The stop command's answer, with the given options beside the usual ones, to a stop of a session with no Touch, in a
 * clone where the given files changed, and how often its check ran; the check fails.
 */
const stopCommandAnswer = Effect.fnUntraced(function* (options: Options, files: Files) {
  const { root } = yield* clonedRepository();
  const tools = yield* toolsWith('1', DATED_TRANSCRIPT);
  yield* writeFiles(root, files);

  const decision = yield* checkAnswer(root, tools, Struct.assign(optionsFor(tools), options));
  const calls = yield* callsIn(tools);

  return {
    decision,
    runs: calls.length,
  };
});

/**
 * A file under `apps/`, which the stop command's `whenChanged` covers.
 */
const COVERED = {
  'apps/web/form.ts': 'export {};',
};

/**
 * A file the stop command's `whenChanged` does not cover.
 */
const OUTSIDE = {
  'docs/notes.md': 'text',
};

/**
 * A changed file, for the references check, which looks at no file.
 */
const CHANGED = {
  'a.ts': '',
};

layer(SESSION_STATE_LAYER)('the when option of a stop check, in a session with no Touch', (it) => {
  it.effect(
    'references: touched (the default) never runs',
    () => {
      return Effect.gen(function* () {
        const absent = yield* referencesAnswer({}, CHANGED);

        const touched = yield* referencesAnswer(
          {
            when: 'touched',
          },
          CHANGED,
        );

        assert.strictEqual(absent._tag, 'Allow');
        assert.strictEqual(touched._tag, 'Allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'references: changed runs on a changed file and not on a clean tree',
    () => {
      return Effect.gen(function* () {
        const options = {
          when: 'changed',
        };

        const clean = yield* referencesAnswer(options, {});
        const changed = yield* referencesAnswer(options, CHANGED);

        assert.strictEqual(clean._tag, 'Allow');
        assert.include(blockText(changed), '#12');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'references: always runs on a clean tree',
    () => {
      return Effect.gen(function* () {
        const decision = yield* referencesAnswer(
          {
            when: 'always',
          },
          {},
        );

        assert.include(blockText(decision), '#12');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'stop-command: touched (the default) never runs',
    () => {
      return Effect.gen(function* () {
        const absent = yield* stopCommandAnswer({}, COVERED);

        const touched = yield* stopCommandAnswer(
          {
            when: 'touched',
          },
          COVERED,
        );

        assert.strictEqual(absent.decision._tag, 'Allow');
        assert.strictEqual(absent.runs, 0);
        assert.strictEqual(touched.runs, 0);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'stop-command: changed runs on a changed file that matches whenChanged only',
    () => {
      return Effect.gen(function* () {
        const options = {
          when: 'changed',
        };

        const clean = yield* stopCommandAnswer(options, {});
        const outside = yield* stopCommandAnswer(options, OUTSIDE);
        const matching = yield* stopCommandAnswer(options, COVERED);

        assert.strictEqual(clean.runs, 0);
        assert.strictEqual(outside.runs, 0);
        assert.strictEqual(matching.runs, 1);
        assert.strictEqual(matching.decision._tag, 'BlockStop');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'stop-command: always judges at every stop, whatever the Touch',
    () => {
      return Effect.gen(function* () {
        const matching = yield* stopCommandAnswer(
          {
            when: 'always',
          },
          COVERED,
        );

        assert.strictEqual(matching.runs, 1);
        assert.strictEqual(matching.decision._tag, 'BlockStop');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
