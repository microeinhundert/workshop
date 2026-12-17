import { assert, describe, it } from '@effect/vitest';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Function, Option, Ref } from 'effect';
import { TestClock } from 'effect/testing';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { RECORDING_DEADLINE } from '#src/features/hook/lib/unresolved-recording.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { type Policy, PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import type { UnresolvedEntry, UnresolvedMode } from '#src/features/hook/model/unresolved-commands.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';

/**
 * A `PreToolUse` Policy with the given name that answers the given Decision.
 */
const deciding = (name: string, decision: typeof DecisionSchema.Type): Policy => {
  return {
    events: ['PreToolUse'],
    failMode: 'closed',
    id: PolicyIdSchema.make(name),
    run: Function.constant(Effect.succeed(decision)),
    timeout: Duration.seconds(2),
  };
};

/**
 * A guard's question about a construct it could not resolve.
 */
const UNRESOLVED = DecisionSchema.cases.Ask.make({
  reason: 'harness-kit cannot tell what this command writes.',
  unresolved: {
    guarded: 'the protected files',
    items: ['$(cat target.txt)'],
  },
});

/**
 * A question of a Policy that resolved the call.
 */
const PUSH_QUESTION = DecisionSchema.cases.Ask.make({
  reason: 'This command pushes to a protected branch.',
});

/**
 * A guard's refusal of a resolved write into what it guards.
 */
const GUARDED_WRITE = DecisionSchema.cases.Deny.make({
  fix: 'Leave it as it is.',
  reason: 'This command writes harness.config.ts.',
});

/**
 * The call every case dispatches.
 */
const CALL = preToolUse('echo x > "$(cat target.txt)"');

/**
 * Dispatches the call to the given Policies under the given mode and gives the Verdict with the entries recorded.
 */
const dispatched = Effect.fnUntraced(function* (mode: UnresolvedMode, policies: readonly Policy[]) {
  const recorded = yield* Ref.make<readonly UnresolvedEntry[]>([]);

  const verdict = yield* dispatchHook(policies, CALL, {
    mode,
    record: (entry) => {
      return Ref.update(recorded, Array.append(entry));
    },
  });

  const entries = yield* Ref.get(recorded);

  return {
    entries,
    verdict,
  };
});

describe('Hook dispatch of unresolved commands', () => {
  it.effect('asks about an unresolved command under ask, and logs that it asked', () => {
    return Effect.gen(function* () {
      const { entries, verdict } = yield* dispatched('ask', [deciding('path-guard', UNRESOLVED)]);

      assert.isTrue(Option.isSome(verdict.question));

      assert.deepStrictEqual(
        Array.map(entries, (entry) => {
          return [entry.outcome, entry.mode, entry.policies];
        }),
        [['asked', 'ask', ['path-guard']]],
      );
    });
  });

  it.effect('lets an unresolved command through under allow, and logs that it allowed it', () => {
    return Effect.gen(function* () {
      const { entries, verdict } = yield* dispatched('allow', [deciding('path-guard', UNRESOLVED)]);

      assert.deepStrictEqual([verdict.question, verdict.denial], [Option.none(), Option.none()]);

      assert.deepStrictEqual(
        Array.map(entries, (entry) => {
          return [entry.outcome, entry.command, entry.unresolved];
        }),
        [['allowed', 'echo x > "$(cat target.txt)"', ['$(cat target.txt)']]],
      );
    });
  });

  it.effect('keeps a resolved guarded write denied and the other Policies questions under allow', () => {
    return Effect.gen(function* () {
      const denied = yield* dispatched('allow', [deciding('self-protection', GUARDED_WRITE), deciding('path-guard', UNRESOLVED)]);
      const asked = yield* dispatched('allow', [deciding('branch-guard', PUSH_QUESTION), deciding('path-guard', UNRESOLVED)]);

      assert.deepStrictEqual([denied.verdict.denial, asked.verdict.question], [Option.some('This command writes harness.config.ts.\nFix: Leave it as it is.'), Option.some('This command pushes to a protected branch.')]);

      assert.deepStrictEqual(
        Array.map([...denied.entries, ...asked.entries], (entry) => {
          return entry.outcome;
        }),
        ['denied', 'asked'],
      );
    });
  });

  it.effect('logs nothing for a call no guard flagged', () => {
    return Effect.gen(function* () {
      const { entries } = yield* dispatched('allow', [deciding('branch-guard', PUSH_QUESTION)]);

      assert.deepStrictEqual(entries, []);
    });
  });

  it.effect('keeps the answer when recording the entry dies', () => {
    return Effect.gen(function* () {
      const verdict = yield* dispatchHook([deciding('path-guard', UNRESOLVED)], CALL, {
        mode: 'allow',
        record: Function.constant(Effect.die(new Error('the disk is full'))),
      });

      assert.deepStrictEqual([verdict.question, verdict.denial], [Option.none(), Option.none()]);
    });
  });

  it.effect('gives up a recording that does not finish within the deadline and keeps the answer', () => {
    return Effect.gen(function* () {
      const fiber = yield* forkUntilSleeping(
        dispatchHook([deciding('path-guard', GUARDED_WRITE)], CALL, {
          mode: 'allow',
          record: Function.constant(Effect.never),
        }),
        RECORDING_DEADLINE,
      );

      yield* TestClock.adjust(RECORDING_DEADLINE);
      const verdict = yield* Fiber.join(fiber);

      assert.isTrue(Option.isSome(verdict.denial));
    });
  });
});
