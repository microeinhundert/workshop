import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, structuredLogs } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Layer, Path, Schema } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import type { CodeGraphOptionsSchema } from '#src/features/codegraph/model/codegraph-options.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { codeGraphStarted, fakeCodeGraphCheckout, hangingCodeGraphCheckout, LOCK_FILE, lockedCodeGraphCheckout, RECORDED_ARGUMENTS, recordedArguments } from '#tests/helpers/fake-codegraph.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * The options of the Policy as a configuration writes them.
 */
type WrittenOptions = typeof CodeGraphOptionsSchema.Encoded;

/**
 * Turns the sync at a stop on.
 */
const SYNCING: WrittenOptions = {
  syncAtStop: true,
};

/**
 * Runs the Policy the options build at a stop in the given checkout, and returns its Decision.
 */
const stopAt = Effect.fnUntraced(function* (root: string, options: WrittenOptions) {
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

/**
 * The record of the last sync at a stop of the entry `codegraph`, in the session state.
 */
const RECORD = 'codegraph-stop-sync/codegraph';

/**
 * Writes the text as the record of the last sync at a stop, as a corrupt or foreign record would hold it.
 */
const recordSync = Effect.fnUntraced(function* (root: string, text: string) {
  const sessionState = yield* SessionState;

  yield* sessionState.write(stopIn(root, root), RECORD, text);
});

/**
 * A `codegraph_stop_sync_failed` line of the structured test logger.
 */
const StopSyncFailedLog = Schema.Struct({
  annotations: Schema.Struct({
    problem: Schema.String,
    root: Schema.String,
  }),
  message: Schema.Literal('codegraph_stop_sync_failed'),
});

/**
 * Decodes the lines the structured test logger printed as `codegraph_stop_sync_failed` lines.
 */
const decodeStopSyncFailedLogs = Schema.decodeUnknownEffect(Schema.Array(StopSyncFailedLog));

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(SESSION_STATE_LAYER, structuredLogs), {
  buildPerTest: true,
})('CODEGRAPH_CONSTRUCTOR at a stop', (it) => {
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

      const options: WrittenOptions = {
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
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeStopSyncFailedLogs);

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));

      assert.deepStrictEqual(
        Array.map(lines, ({ annotations }) => {
          return annotations.root;
        }),
        [root],
      );

      assert.include(lines[0]?.annotations.problem, 'database is locked');
    });
  });

  it.effect('clears the lock of a dead process and syncs at a stop', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphCheckout('2147483646|');

      yield* recordTouch(stopIn(root, root), root);

      yield* stopAt(root, SYNCING);

      const recorded = yield* recordedArguments(root);
      const locked = yield* fileSystem.exists(path.join(root, LOCK_FILE));
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeStopSyncFailedLogs);
      assert.strictEqual(recorded, `sync ${root}`);
      assert.isFalse(locked);
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('logs the live holder of the lock, without advising codegraph unlock', () => {
    return Effect.gen(function* () {
      // Process 1 always lives.
      const root = yield* lockedCodeGraphCheckout('1|');

      yield* recordTouch(stopIn(root, root), root);

      const decision = yield* stopAt(root, SYNCING);
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeStopSyncFailedLogs);

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));
      assert.include(lines[0]?.annotations.problem, 'locked by a running process (PID 1, most likely the CodeGraph MCP server');
      assert.notInclude(lines[0]?.annotations.problem, 'unlock');
    });
  });

  it.effect('lets the stop through, with the warning, when the sync outlasts the deadline', () => {
    return Effect.gen(function* () {
      const root = yield* hangingCodeGraphCheckout;
      yield* recordTouch(stopIn(root, root), root);

      const stop = yield* forkUntilSleeping(
        stopAt(root, {
          ...SYNCING,
          deadlineMillis: 300,
        }),
        Duration.millis(300),
      );

      yield* codeGraphStarted(root);
      yield* TestClock.adjust(Duration.millis(300));
      const decision = yield* Fiber.join(stop);
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeStopSyncFailedLogs);

      assert.deepStrictEqual(decision, DecisionSchema.cases.Allow.make({}));
      assert.lengthOf(lines, 1);
      assert.include(lines[0]?.annotations.problem, 'the check took longer than 300ms');
    });
  });

  it.effect('syncs at a stop whose record is not a whole number of milliseconds', () => {
    return Effect.gen(function* () {
      const root = yield* touchedCheckout;

      yield* recordSync(root, `${Number.POSITIVE_INFINITY}`);
      yield* stopAt(root, SYNCING);
      const ran = yield* synced(root);

      assert.isTrue(ran);
    });
  });

  it.effect('syncs at a stop whose record is blank, which Number() would read as the time 0', () => {
    return Effect.gen(function* () {
      const root = yield* touchedCheckout;

      yield* recordSync(root, ' ');
      yield* stopAt(root, SYNCING);
      const ran = yield* synced(root);

      assert.isTrue(ran);
    });
  });

  it.effect('syncs at a stop whose record lies after now', () => {
    return Effect.gen(function* () {
      const root = yield* touchedCheckout;

      yield* recordSync(root, '9999999999999');
      yield* stopAt(root, SYNCING);
      const ran = yield* synced(root);

      assert.isTrue(ran);
    });
  });
});
