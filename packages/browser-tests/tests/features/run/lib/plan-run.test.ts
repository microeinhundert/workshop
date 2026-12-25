import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { type Deadline, deadlineAfter } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import { CaseSpecs } from '#src/features/run/api/spec-run.ts';
import { runCases } from '#src/features/run/lib/plan-run.ts';
import { caseSpecsStub, PASSED } from '#tests/helpers/case-specs-stub.ts';
import { PLANNED_CASE } from '#tests/helpers/planned-cases.ts';

/**
 * What a run reports whose deadline left its one case out.
 */
const LEFT_OUT = {
  cases: [],
  notTested: [
    {
      reason: "The run's time limit was reached before this case finished.",
      userStory: PLANNED_CASE.userStory,
    },
  ],
};

/**
 * Runs one planned case under a deadline that has passed: authoring its spec is a defect.
 */
const runPastDeadline = Effect.fnUntraced(function* (deadline: Deadline) {
  const workspace = yield* specWorkspace('/checkout');

  return yield* runCases([PLANNED_CASE], {
    authorFor: () => {
      return Effect.die('a case past the deadline was authored');
    },
    deadline,
    options: {
      url: 'http://localhost:8787',
    },
    results: workspace.folder,
    workspace,
  }).pipe(
    Effect.provideService(
      CaseSpecs,
      caseSpecsStub(() => {
        return PASSED;
      }),
    ),
  );
});

layer(NodeServices.layer)('Plan run', (it) => {
  it.effect('leaves a case out as not tested when the deadline has passed before it starts', () => {
    return Effect.gen(function* () {
      const deadline = yield* deadlineAfter(Duration.minutes(1));

      yield* TestClock.adjust(Duration.minutes(1));
      const outcome = yield* runPastDeadline(deadline);

      assert.deepStrictEqual(outcome, LEFT_OUT);
    });
  });

  it.effect('keeps to its time limit though the time of day was set back meanwhile', () => {
    return Effect.gen(function* () {
      yield* TestClock.adjust(Duration.hours(2));
      const deadline = yield* deadlineAfter(Duration.minutes(1));

      yield* TestClock.setTime(0);
      yield* TestClock.adjust(Duration.minutes(1));
      const outcome = yield* runPastDeadline(deadline);

      assert.deepStrictEqual(outcome, LEFT_OUT);
    });
  });
});
