import { assert, layer } from '@effect/vitest';
import { forkUntilSleeping, startSignal, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Fiber, Function, Option } from 'effect';
import { TestClock } from 'effect/testing';

import { encodeAnswer } from '#src/features/hook/model/claude-code/hook-answer-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { KEEP_AWAKE_TIMEOUT } from '#src/features/power/model/keep-awake-options.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { StateEntryRefused } from '#src/features/session/model/session-failures.ts';
import { answering, CAFFEINATE, keepAwakeWorld, keepAwakeWorldWith, LINT_BLOCK, NO_COMMAND, OPTIONS, promptIn, recordedPid, stopIn } from '#tests/helpers/keep-awake-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('keepAwakePolicy', (it) => {
  it.effect('a prompt starts the keep-awake command and records its PID in the session’s PID file', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen, {
        record: Option.some({
          command: CAFFEINATE,
          pid: 100,
          started: 'started 100',
        }),
        running: [[100, CAFFEINATE]],
      });
    }).pipe(withEnvironment({}));
  });

  it.effect('without a configured command a prompt starts the first default the machine has, capped at an hour', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['systemd-inhibit'], NO_COMMAND);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.running, [[100, 'systemd-inhibit --what=idle --who=harness-kit --why=An agent turn is running sleep 3600']]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a prompt on a machine without the keep-awake command starts nothing, writes no PID file and prints nothing', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld([], NO_COMMAND);

      const verdict = yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');
      const printed = yield* encodeAnswer('UserPromptSubmit', verdict);

      assert.deepStrictEqual([seen.record, seen.running, printed], [Option.none(), [], Option.none()]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a second prompt replaces the keep-awake process rather than stacking', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.running, [[101, CAFFEINATE]]);
      assert.deepStrictEqual(recordedPid(seen), Option.some(101));
    }).pipe(withEnvironment({}));
  });

  it.effect('a prompt another Policy refuses starts no turn, so nothing is started', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      const deny = answering(
        DecisionSchema.cases.Deny.make({
          fix: 'Ask without the secret.',
          reason: 'The prompt names a secret.',
        }),
      );

      yield* world.dispatch(promptIn(world.root, 'session-1'), [deny]);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.running, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('a stop that a stop check blocks re-arms the keep-awake process for the turn that goes on', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], OPTIONS);

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* world.dispatch(stopIn(world.root, 'session-1'), [LINT_BLOCK]);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.running, [[101, CAFFEINATE]]);
      assert.deepStrictEqual(recordedPid(seen), Option.some(101));
    }).pipe(withEnvironment({}));
  });

  it.effect('a blocked stop releases the keep-awake process when re-arming is turned off', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorld(['caffeinate'], {
        ...OPTIONS,
        rearmOnStopBlock: false,
      });

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      yield* world.dispatch(stopIn(world.root, 'session-1'), [LINT_BLOCK]);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual(seen.running, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('a keep-awake process whose PID file cannot be written is stopped again', () => {
    return Effect.gen(function* () {
      const world = yield* keepAwakeWorldWith(['caffeinate'], OPTIONS, (sessionState) => {
        return SessionState.of({
          ...sessionState,
          write: Function.constant(
            Effect.fail(
              StateEntryRefused.make({
                message: 'The PID file is refused.',
                path: 'keep-awake',
              }),
            ),
          ),
        });
      });

      yield* world.dispatch(promptIn(world.root, 'session-1'), []);
      const seen = yield* world.observe('session-1');

      assert.deepStrictEqual([seen.record, seen.running], [Option.none(), []]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a keep-awake process whose PID file write outlasts the Policy’s timeout is stopped again', () => {
    return Effect.gen(function* () {
      const write = yield* startSignal('the write of the PID file');

      const world = yield* keepAwakeWorldWith(['caffeinate'], OPTIONS, (sessionState) => {
        return SessionState.of({
          ...sessionState,
          write: Function.constant(Effect.andThen(write.give, Effect.never)),
        });
      });

      const dispatched = yield* forkUntilSleeping(world.dispatch(promptIn(world.root, 'session-1'), []), KEEP_AWAKE_TIMEOUT);

      yield* write.started;

      const during = yield* world.observe('session-1');

      yield* TestClock.adjust(KEEP_AWAKE_TIMEOUT);
      yield* Fiber.join(dispatched);
      const after = yield* world.observe('session-1');

      assert.deepStrictEqual([during.running, after.running], [[[100, CAFFEINATE]], []]);
    }).pipe(withEnvironment({}));
  });
});
