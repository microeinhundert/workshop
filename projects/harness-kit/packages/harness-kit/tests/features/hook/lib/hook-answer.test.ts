import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Fiber, Function, Number, PlatformError, Ref, Sink, Stdio, Stream } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { answerHook } from '#src/features/hook/lib/hook-answer.ts';
import type { HookEvent } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { type Decision, DecisionSchema } from '#src/features/hook/model/decision.ts';
import { HookPolicies } from '#src/features/hook/model/hook-policies.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { hookPayload } from '#src/features/testing/lib/hook-payloads.ts';
import { HOOK_INPUT_DEADLINE } from '#src/shared/lib/hook-input.ts';
import { hookStdio } from '#src/shared/lib/hook-stdio.ts';

/**
 * The standard I/O of a hook process whose standard input cannot be read.
 */
const unreadableStdio = Stdio.make({
  args: Effect.succeed([]),
  stderr: Function.constant(Sink.drain),
  stdin: Stream.failSync(() => {
    return PlatformError.badArgument({
      description: 'stdin closed',
      method: 'read',
      module: 'Stdio',
    });
  }),
  stdout: Function.constant(Sink.drain),
});

/**
 * The standard I/O of a hook process whose standard input never closes.
 */
const openStdio = Stdio.make({
  args: Effect.succeed([]),
  stderr: Function.constant(Sink.drain),
  stdin: Stream.never,
  stdout: Function.constant(Sink.drain),
});

/**
 * No Policies at all.
 */
const NO_POLICIES = HookPolicies.of({
  policies: [],
});

/**
 * A closed Policy of every event that answers the given Decision.
 */
const deciding = (decision: Decision): Policy => {
  return {
    events: ['PostToolUse', 'PostToolUseFailure', 'PreToolUse', 'SessionStart', 'Stop', 'SubagentStop', 'UserPromptSubmit'],
    failMode: 'closed',
    id: PolicyIdSchema.make('stand-in'),
    run: Function.constant(Effect.succeed(decision)),
    timeout: Duration.seconds(1),
  };
};

/**
 * Answers a hook of the given event, configured with the given Policies, on the given payload text.
 */
const answerWith = (policies: readonly Policy[], event: HookEvent, payload: string) => {
  return answerHook(event).pipe(
    Effect.provideService(Stdio.Stdio, hookStdio(payload)),
    Effect.provideService(
      HookPolicies,
      HookPolicies.of({
        policies,
      }),
    ),
  );
};

/**
 * Runs an effect on the session state it has, with the given effect as its sweep.
 */
const withSweep = (sweep: Effect.Effect<number>) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.provideServiceEffect(
      effect,
      SessionState,
      SessionState.useSync((sessionState) => {
        return SessionState.of({
          ...sessionState,
          sweep: Function.constant(sweep),
        });
      }),
    );
  };
};

// The hook writes its debug log, when it is on, to the session state; a test console per case.
layer(inMemorySessionState([]), {
  buildPerTest: true,
})('Hook answer', (it) => {
  it.effect('fails closed when its standard input is still open at the deadline', () => {
    return Effect.gen(function* () {
      const answer = yield* answerHook('PreToolUse').pipe(Effect.provideService(Stdio.Stdio, openStdio), Effect.provideService(HookPolicies, NO_POLICIES), Effect.flip, Effect.forkChild);

      yield* TestClock.adjust(HOOK_INPUT_DEADLINE);

      const failure = yield* Fiber.join(answer);
      assert.include(failure.message, 'its standard input was still open after 5s');
    });
  });

  it.effect('fails with the reason when its standard input cannot be read', () => {
    return Effect.gen(function* () {
      const failure = yield* answerHook('PreToolUse').pipe(Effect.provideService(Stdio.Stdio, unreadableStdio), Effect.provideService(HookPolicies, NO_POLICIES), Effect.flip);

      assert.include(failure.message, 'its standard input could not be read');
    });
  });

  it.effect('refuses the call its Policies deny', () => {
    return Effect.gen(function* () {
      const payload = yield* hookPayload('PreToolUse');

      const deny = DecisionSchema.cases.Deny.make({
        fix: 'Push to a feature branch.',
        reason: 'Pushing to main is not allowed.',
      });

      const failure = yield* Effect.flip(answerWith([deciding(deny)], 'PreToolUse', payload));

      assert.deepStrictEqual([failure._tag, failure.message], ['HookRefused', 'Pushing to main is not allowed.\nFix: Push to a feature branch.']);
    });
  });

  it.effect('prints the context its Policies give a tool call that failed, for the agent to read beside the error', () => {
    return Effect.gen(function* () {
      const payload = yield* hookPayload('PostToolUseFailure');

      const context = DecisionSchema.cases.Context.make({
        text: 'Install the dependencies first.',
      });

      yield* answerWith([deciding(context)], 'PostToolUseFailure', payload);

      const printed = yield* TestConsole.logLines;
      assert.deepStrictEqual(printed, ['{"hookSpecificOutput":{"additionalContext":"Install the dependencies first.","hookEventName":"PostToolUseFailure"}}']);
    });
  });

  it.effect('prints the answer of its Policies on standard output', () => {
    return Effect.gen(function* () {
      const payload = yield* hookPayload('Stop');

      const block = DecisionSchema.cases.BlockStop.make({
        fix: 'Commit it.',
        reason: 'The work is not saved.',
      });

      yield* answerWith([deciding(block)], 'Stop', payload);

      const printed = yield* TestConsole.logLines;
      assert.deepStrictEqual(printed, [String.raw`{"decision":"block","reason":"The work is not saved.\nFix: Commit it."}`]);
    });
  });

  it.effect('prints nothing for a prompt its Policies allow', () => {
    return Effect.gen(function* () {
      const payload = yield* hookPayload('UserPromptSubmit');

      yield* answerWith([deciding(DecisionSchema.cases.Allow.make({}))], 'UserPromptSubmit', payload);

      const printed = yield* TestConsole.logLines;
      assert.deepStrictEqual(printed, []);
    });
  });

  it.effect('refuses through its closed Policies a payload of its event that lacks the fields they read', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(answerWith([deciding(DecisionSchema.cases.Allow.make({}))], 'PreToolUse', '{"hook_event_name":"PreToolUse"}'));

      assert.include(failure.message, 'The hook could not read its PreToolUse payload');
    });
  });

  it.effect('never blocks a session start, turning what stops it into a notice', () => {
    return Effect.gen(function* () {
      yield* answerWith([], 'SessionStart', 'not json');

      const printed = yield* TestConsole.logLines;

      assert.lengthOf(printed, 1);
      assert.include(printed[0], 'harness-kit could not check the session start: HookInputInvalid: The hook could not read its Claude Code payload: its input is not JSON with a known hook_event_name (');
    });
  });

  it.effect('sweeps the session state once at a session start and at no other event', () => {
    return Effect.gen(function* () {
      const sweeps = yield* Ref.make(0);
      const start = yield* hookPayload('SessionStart');
      const stop = yield* hookPayload('Stop');

      yield* Effect.gen(function* () {
        yield* answerWith([], 'SessionStart', start);
        yield* answerWith([], 'Stop', stop);
      }).pipe(withSweep(Effect.as(Ref.update(sweeps, Number.increment), 1)));

      const swept = yield* Ref.get(sweeps);

      assert.strictEqual(swept, 1);
    });
  });

  it.effect('answers a session start whose sweep dies as one whose sweep ran', () => {
    return Effect.gen(function* () {
      const start = yield* hookPayload('SessionStart');

      yield* answerWith([], 'SessionStart', start).pipe(withSweep(Effect.die('the sweep broke')));

      const printed = yield* TestConsole.logLines;
      assert.deepStrictEqual(printed, []);
    });
  });
});
