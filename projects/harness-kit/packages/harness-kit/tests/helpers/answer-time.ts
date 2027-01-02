import { assert } from '@effect/vitest';
import { Console, Duration, Effect } from 'effect';

import { type Caller, isPassed, timedAnswer, type ToolCall } from '#tests/helpers/repository-policies.ts';

/**
 * The most CPU time the hook may use to answer a call with a long text, as a multiple of what it uses
 * right after for a call that carries the same text where no Policy searches it. A slow or loaded machine
 * inflates both, and a slow pattern the first alone, which a limit in seconds cannot tell apart. The
 * dearest text of the suites takes 3.8 times as much on the owner's Mac and 4.9 times on a runner of CI.
 *
 * Three of the Policies read no line longer than 10,000 characters (`READ_LIMIT` of the configuration), up to
 * which a pattern whose time grows with the square of the line may stay within the limit. One that grows faster,
 * or reads a far longer text, goes past it: the `merge-target` and `brief-attribution` Policies read every text
 * whole, since they would let what they left unread pass, so their time may grow only with the text's length.
 */
const MOST_TIMES_UNREAD = 7;

/**
 * How often a case that failed runs again: other work on the machine can come between the two calls, while a slow
 * pattern is slow in every run. A run that never ends is stopped by the test's timeout.
 */
export const ANSWER_RETRIES = 2;

/**
 * Asserts that the hook answers a caller's call, which holds a long text, as
 * expected, and within {@link MOST_TIMES_UNREAD} of the same text left unread.
 */
export const assertAnsweredInTime = Effect.fnUntraced(function* (caller: Caller, call: ToolCall, expected: typeof isPassed) {
  const { cpu, run, unread } = yield* timedAnswer(caller, call);
  const times = Duration.toMillis(cpu) / Duration.toMillis(unread.cpu);
  const measured = `the hook used ${Duration.format(cpu)} of CPU time, ${times.toFixed(2)} times the ${Duration.format(unread.cpu)} of the same text unread; it may use ${MOST_TIMES_UNREAD} times`;

  // Printed on every run, so a passing run can be compared with a failing one.
  yield* Console.log(measured);
  assert.isTrue(expected(run), `the hook exited ${run.exitCode}: ${run.stdout}${run.stderr}`);
  assert.isTrue(isPassed(unread.run), `the hook exited ${unread.run.exitCode} for the text unread: ${unread.run.stdout}${unread.run.stderr}`);
  assert.isBelow(times, MOST_TIMES_UNREAD, measured);
});
