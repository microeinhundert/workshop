import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Option, Result } from 'effect';

import { CaseIdSchema } from '#src/features/plan/model/case-id.ts';
import { requireSelectedCases } from '#src/features/plan/model/case-selection.ts';
import type { CandidatePlan, PlannedCase } from '#src/features/plan/model/plan.ts';

/**
 * A planned case with the given id, covering a test plan item when one is given.
 */
const planned = (id: string, testPlanItem: Option.Option<string> = Option.none()): PlannedCase => {
  return {
    bflBehaviour: 'success',
    id: CaseIdSchema.make(id),
    scenario: [
      {
        builder: 'completed-generations',
        count: 1,
      },
    ],
    seededState: 'One completed generation.',
    steps: [
      {
        action: 'Open the library.',
        expected: 'It shows one image.',
      },
    ],
    testPlanItem,
    userStory: `Story of ${id}`,
    usesOneOffBuilder: false,
  };
};

/**
 * A proposal of the planner with the given cases.
 */
const proposal = (first: PlannedCase, ...rest: readonly PlannedCase[]): CandidatePlan => {
  return {
    cases: [first, ...rest],
    kind: 'cases',
  };
};

describe('Case selection', () => {
  it('runs every proposed case when they fit the cap', () => {
    const plan = requireSelectedCases(proposal(planned('one'), planned('two')), {
      maxCases: 5,
      testPlanItems: [],
    });

    assertSuccess(plan, {
      cases: [planned('one'), planned('two')],
      kind: 'cases',
      notTested: [],
    });
  });

  it('lists the cases over the cap as not tested, keeping the first proposed', () => {
    const plan = requireSelectedCases(proposal(planned('one'), planned('two'), planned('three')), {
      maxCases: 2,
      testPlanItems: [],
    });

    assertSuccess(plan, {
      cases: [planned('one'), planned('two')],
      kind: 'cases',
      notTested: [
        {
          reason: 'Over the limit of cases for one run.',
          userStory: 'Story of three',
        },
      ],
    });
  });

  it("always runs the cases of the test plan, ahead of the planner's own", () => {
    const fromPlan = planned('from-plan', Option.some('Rejects a bad key'));

    const plan = requireSelectedCases(proposal(planned('one'), planned('two'), fromPlan), {
      maxCases: 2,
      testPlanItems: ['Rejects a bad key'],
    });

    assertSuccess(plan, {
      cases: [fromPlan, planned('one')],
      kind: 'cases',
      notTested: [
        {
          reason: 'Over the limit of cases for one run.',
          userStory: 'Story of two',
        },
      ],
    });
  });

  it('runs every case of the test plan even when they exceed the cap', () => {
    const first = planned('first', Option.some('First item'));
    const second = planned('second', Option.some('Second item'));

    const plan = requireSelectedCases(proposal(first, second, planned('extra')), {
      maxCases: 1,
      testPlanItems: ['First item', 'Second item'],
    });

    assertSuccess(plan, {
      cases: [first, second],
      kind: 'cases',
      notTested: [
        {
          reason: 'Over the limit of cases for one run.',
          userStory: 'Story of extra',
        },
      ],
    });
  });

  it('rejects a plan that leaves a test plan item uncovered', () => {
    const plan = requireSelectedCases(proposal(planned('one')), {
      maxCases: 5,
      testPlanItems: ['Rejects a bad key'],
    });

    assert.include(plan.pipe(Result.flip, Result.getOrThrow).message, 'no case covers the test plan item "Rejects a bad key"');
  });

  it('rejects a plan whose cases share an id', () => {
    const plan = requireSelectedCases(proposal(planned('same'), planned('same')), {
      maxCases: 5,
      testPlanItems: [],
    });

    assert.include(plan.pipe(Result.flip, Result.getOrThrow).message, 'two cases share the id "same"');
  });

  it('accepts "nothing to test" for a pull request without a test plan', () => {
    const nothing: CandidatePlan = {
      kind: 'nothing-to-test',
      reason: 'A pure refactor.',
    };

    assertSuccess(
      requireSelectedCases(nothing, {
        maxCases: 5,
        testPlanItems: [],
      }),
      nothing,
    );
  });

  it('rejects "nothing to test" when the pull request has a test plan, naming the reason Claude gave', () => {
    const plan = requireSelectedCases(
      {
        kind: 'nothing-to-test',
        reason: 'A pure refactor.',
      },
      {
        maxCases: 5,
        testPlanItems: ['Rejects a bad key'],
      },
    );

    assert.include(plan.pipe(Result.flip, Result.getOrThrow).message, 'finds nothing to test ("A pure refactor.")');
  });
});
