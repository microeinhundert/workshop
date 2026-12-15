import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Function, Logger, MutableRef, pipe, String } from 'effect';

import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runHarnessKitWith } from '#tests/helpers/harness-kit-run.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A Policy that denies every Bash call.
 */
const DENY_ALL: Policy = {
  events: ['PreToolUse'],
  failMode: 'closed',
  id: PolicyIdSchema.make('deny-all'),
  run: Function.constant(
    Effect.succeed(
      DecisionSchema.cases.Deny.make({
        fix: 'Ask first.',
        reason: 'Nothing runs here.',
      }),
    ),
  ),
  timeout: Duration.seconds(1),
};

/**
 * A Policy that dies, and fails open.
 */
const BROKEN: Policy = {
  events: ['PreToolUse'],
  failMode: 'open',
  id: PolicyIdSchema.make('broken'),
  run: Function.constant(Effect.die(new Error('a bug'))),
  timeout: Duration.seconds(1),
};

/**
 * The session state of the context, except that every write dies.
 */
const DYING_WRITES = SessionState.useSync((sessionState) => {
  return SessionState.of({
    ...sessionState,
    write: Function.constant(Effect.die(new Error('the disk is gone'))),
  });
});

/**
 * Runs a `PreToolUse` hook in a repository with the given environment, and gives the session's debug log entries.
 */
const debugRun = Effect.fn('debugRun')(function* (env: { readonly [Name in string]: string }) {
  const root = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  const call = {
    ...preToolUse('git status'),
    cwd: root,
  };

  const environment = withEnvironment({
    ...env,
    CLAUDE_PROJECT_DIR: root,
  });

  yield* runHarnessKitWith([DENY_ALL, BROKEN], ['hook', 'PreToolUse'], hookPayloadOf(call)).pipe(environment, Effect.flip);

  const sessionState = yield* SessionState;

  return yield* sessionState.list(call, 'debug').pipe(environment);
});

layer(SESSION_STATE_LAYER)('Debug log', (it) => {
  it.effect('writes each Decision, its timing and a failed open Policy to the state dir under HARNESS_KIT_DEBUG=1', () => {
    return Effect.gen(function* () {
      const entries = yield* debugRun({
        HARNESS_KIT_DEBUG: '1',
      });

      const log = Array.join(entries, '\n');
      assert.lengthOf(entries, 1);
      assert.include(log, 'message=policy_decided');
      assert.include(log, 'policy=deny-all');
      assert.include(log, 'decision=Deny');
      assert.include(log, 'duration_ms=');
      assert.include(log, 'message=policy_failed_open');
    });
  });

  it.effect('writes no debug log without HARNESS_KIT_DEBUG=1', () => {
    return Effect.gen(function* () {
      const entries = yield* debugRun({});

      assert.deepStrictEqual(entries, []);
    });
  });

  it.effect('answers as it would without the log when writing the debug log dies', () => {
    return Effect.gen(function* () {
      const call = preToolUse('git status');

      const failure = yield* runHarnessKitWith([DENY_ALL], ['hook', 'PreToolUse'], hookPayloadOf(call)).pipe(
        withEnvironment({
          HARNESS_KIT_DEBUG: 'true',
        }),
        Effect.provideServiceEffect(SessionState, DYING_WRITES),
        Effect.flip,
      );

      assert.deepStrictEqual([failure._tag, failure.message], ['HookRefused', 'Nothing runs here.\nFix: Ask first.']);
    });
  });

  it.effect('logs a warning naming the defect when writing the debug log dies', () => {
    return Effect.gen(function* () {
      const warnings = MutableRef.make<readonly string[]>([]);

      const capture = Logger.make((options: Logger.Options<unknown>) => {
        MutableRef.update(warnings, Array.append(Logger.formatLogFmt.log(options)));
      });

      yield* runHarnessKitWith([DENY_ALL], ['hook', 'PreToolUse'], hookPayloadOf(preToolUse('git status'))).pipe(
        withEnvironment({
          HARNESS_KIT_DEBUG: 'true',
        }),
        Effect.provideServiceEffect(SessionState, DYING_WRITES),
        Effect.withLogger(capture),
        Effect.flip,
      );

      assert.isTrue(
        Array.some(MutableRef.get(warnings), (line) => {
          return pipe(line, String.includes('debug_log_write_died')) && pipe(line, String.includes('the disk is gone'));
        }),
      );
    });
  });

  it.effect('writes no debug log when HARNESS_KIT_DEBUG is not a boolean', () => {
    return Effect.gen(function* () {
      const entries = yield* debugRun({
        HARNESS_KIT_DEBUG: 'verbose',
      });

      assert.deepStrictEqual(entries, []);
    });
  });
});
