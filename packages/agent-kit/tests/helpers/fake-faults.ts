import { Array, Effect, Option, Ref, Result, String } from 'effect';

import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { withoutComment } from '#tests/helpers/fake-issue.ts';
import type { Internals } from '#tests/helpers/fake-paths.ts';

/**
 * A call GitHub refuses once: the call whose `<method> <path>` starts with the key.
 */
export interface Fault {
  /**
   * The start of the `<method> <path>` of the call.
   */
  readonly key: string;
  /**
   * Whether the call takes effect before it is refused: GitHub did the write but the answer never came.
   */
  readonly lands: boolean;
  /**
   * The comments that vanish as the call is refused (a person or another run deleted them meanwhile).
   */
  readonly removes: readonly number[];
  /**
   * How many matching calls go through before one is refused.
   */
  readonly skips: number;
}

/**
 * GitHub's refusal of a call.
 */
export const refusal = (call: string) => {
  return GitHubFailed.make({
    message: `no answer for ${call}`,
  });
};

/**
 * The pending faults after a call tripped one: a fault that skips calls skips one fewer, any other is spent.
 */
const afterCall = (pending: readonly Fault[], tripped: Fault) => {
  return Array.filterMap(pending, (candidate) => {
    if (candidate !== tripped) {
      return Result.succeed(candidate);
    }

    if (candidate.skips <= 0) {
      return Result.failVoid;
    }

    return Result.succeed({
      ...candidate,
      skips: candidate.skips - 1,
    });
  });
};

/**
 * Refuses a call that a pending fault names, once, after the comments of the fault vanished; lets any other call pass.
 */
export const tripFault = Effect.fn('FakeRepository.tripFault')(function* (fake: Pick<Internals, 'faults' | 'issue'>, call: string, lands: boolean) {
  const { faults, issue } = fake;
  const pending = yield* Ref.get(faults);

  const tripped = Array.findFirst(pending, (candidate) => {
    return candidate.lands === lands && String.startsWith(call, candidate.key);
  });

  if (Option.isNone(tripped)) {
    return;
  }

  yield* Ref.set(faults, afterCall(pending, tripped.value));

  if (tripped.value.skips > 0) {
    return;
  }

  yield* Ref.update(issue, (held) => {
    return Array.reduce(tripped.value.removes, held, withoutComment);
  });

  return yield* refusal(call);
});
