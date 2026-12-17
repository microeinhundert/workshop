import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { DateTime, Duration, Effect } from 'effect';

import { specWorkspace } from '#src/features/authoring/api/spec-workspace.ts';
import { CaseSpecs } from '#src/features/run/api/spec-run.ts';
import { runCases } from '#src/features/run/lib/plan-run.ts';
import { caseSpecsStub, PASSED } from '#tests/helpers/case-specs-stub.ts';
import { PLANNED_CASE } from '#tests/helpers/planned-cases.ts';

layer(NodeServices.layer)('Plan run', (it) => {
  it.effect('leaves a case out as not tested when the deadline has passed before it starts', () => {
    return Effect.gen(function* () {
      const workspace = yield* specWorkspace('/checkout');
      const now = yield* DateTime.now;

      const outcome = yield* runCases([PLANNED_CASE], {
        authorFor: () => {
          return Effect.die('a case past the deadline was authored');
        },
        deadline: DateTime.subtractDuration(now, Duration.minutes(1)),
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

      assert.deepStrictEqual(outcome, {
        cases: [],
        notTested: [
          {
            reason: "The run's time limit was reached before this case finished.",
            userStory: PLANNED_CASE.userStory,
          },
        ],
      });
    });
  });
});
