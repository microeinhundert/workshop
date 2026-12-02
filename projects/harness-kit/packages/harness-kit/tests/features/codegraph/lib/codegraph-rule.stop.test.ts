import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import type { CodeGraphOptions } from '#src/features/codegraph/model/codegraph-context.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { fakeCodeGraphCheckout, RECORDED_ARGUMENTS, recordedArguments } from '#tests/helpers/fake-codegraph.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * Turns the sync at a stop on.
 */
const SYNCING: CodeGraphOptions = {
  syncAtStop: true,
};

/**
 * Runs the Policy the options build at a stop in the given checkout, and returns its Decision.
 */
const stopAt = Effect.fnUntraced(function* (root: string, options: CodeGraphOptions) {
  const rule = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule(options));

  return yield* rule.run(stopIn(root, root)).pipe(placedAt(root));
});

/**
 * Whether the stand-in `codegraph` ran in the checkout since the record was last cleared.
 */
const synced = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(root, RECORDED_ARGUMENTS));
});

/**
 * Clears the record of the stand-in's runs.
 */
const clearRecord = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.remove(path.join(root, RECORDED_ARGUMENTS));
});

/**
 * A checkout the session touched, whose stand-in `codegraph` syncs.
 */
const touchedCheckout = Effect.gen(function* () {
  const root = yield* fakeCodeGraphCheckout({
    exitCode: 0,
    output: 'Synced 2 changed files',
  });

  yield* recordTouch(stopIn(root, root), root);

  return root;
});

layer(SESSION_STATE_LAYER)('CODEGRAPH_CONSTRUCTOR at a stop', (it) => {
  it.effect('runs at a stop only when the sync at a stop is turned on', () => {
    return Effect.gen(function* () {
      const off = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule({}));
      const on = yield* Effect.fromResult(CODEGRAPH_CONSTRUCTOR.requireRule(SYNCING));

      assert.notInclude(off.events, 'Stop');
      assert.include(on.events, 'Stop');
    });
  });

  it.effect('syncs the index of the checkout at a stop after the session touched it', () => {
    return Effect.gen(function* () {
      const root = yield* touchedCheckout;

      const decision = yield* stopAt(root, SYNCING);
      const recorded = yield* recordedArguments(root);

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));
      assert.strictEqual(recorded, `sync ${root}`);
    });
  });

  it.effect('does not sync at a stop when the options leave it off', () => {
    return Effect.gen(function* () {
      const root = yield* touchedCheckout;

      yield* stopAt(root, {});
      const ran = yield* synced(root);

      assert.isFalse(ran);
    });
  });

  it.effect('does not sync at a stop of a session that touched nothing', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphCheckout({
        exitCode: 0,
        output: 'Synced',
      });

      yield* stopAt(root, SYNCING);
      const ran = yield* synced(root);

      assert.isFalse(ran);
    });
  });

  it.effect('syncs once within the debounce time and again after it', () => {
    return Effect.gen(function* () {
      const root = yield* touchedCheckout;

      const options: CodeGraphOptions = {
        ...SYNCING,
        debounceMillis: 60_000,
      };

      yield* stopAt(root, options);
      yield* clearRecord(root);

      yield* TestClock.adjust(Duration.seconds(30));
      yield* stopAt(root, options);
      const debounced = yield* synced(root);

      yield* TestClock.adjust(Duration.seconds(31));
      yield* stopAt(root, options);
      const again = yield* synced(root);

      assert.isFalse(debounced);
      assert.isTrue(again);
    });
  });

  it.effect('lets the stop through when the sync fails', () => {
    return Effect.gen(function* () {
      const root = yield* fakeCodeGraphCheckout({
        exitCode: 1,
        output: 'database is locked',
      });

      yield* recordTouch(stopIn(root, root), root);

      const decision = yield* stopAt(root, SYNCING);

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));
    });
  });
});
