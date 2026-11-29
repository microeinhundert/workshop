import { Array, Match, Number, Option, Predicate, Result } from 'effect';

import type { CandidatePlan, Plan, PlannedCase } from '#src/features/plan/model/plan.ts';
import type { NothingToTestSchema } from '#src/features/results/model/manifest.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Why a planned case is left out when the plan holds more cases than the cap.
 */
const OVER_THE_CAP = 'Over the limit of cases for one run.';

/**
 * What a selection works from: the items of the pull request's `## Test plan` section and the most cases to run.
 */
interface SelectionRules {
  readonly maxCases: number;
  readonly testPlanItems: readonly string[];
}

/**
 * The failure of a plan that cannot be used as it is; no part of it runs.
 */
const planInvalid = (reason: string) => {
  return ToolFailed.make({
    message: `Claude returned a plan that cannot be used: ${reason}`,
    output: '',
  });
};

/**
 * Whether a case covers the given item of the test plan.
 */
const covers = (item: string) => {
  return (planned: PlannedCase) => {
    return Option.contains(planned.testPlanItem, item);
  };
};

/**
 * The first test plan item no case covers, if any.
 */
const uncoveredItem = (cases: readonly PlannedCase[], testPlanItems: readonly string[]) => {
  return Array.findFirst(testPlanItems, (item) => {
    return !Array.some(cases, covers(item));
  });
};

/**
 * Whether a case covers an item of the pull request's test plan.
 */
const isFromTestPlan = (testPlanItems: readonly string[]) => {
  return (planned: PlannedCase) => {
    return Option.exists(planned.testPlanItem, (item) => {
      return Array.contains(testPlanItems, item);
    });
  };
};

/**
 * The first id that two cases share, if any; ids name the files of a case.
 */
const duplicateId = (cases: readonly PlannedCase[]) => {
  const ids = Array.map(cases, (planned) => {
    return planned.id;
  });

  return Array.findFirst(ids, (id, index) => {
    return Array.contains(Array.take(ids, index), id);
  });
};

/**
 * Splits the planned cases at the cap: the cases of the test plan come first and all run, the planner's own cases
 * fill what the cap leaves, and the rest is listed as not tested.
 */
const applyCap = (cases: readonly PlannedCase[], { maxCases, testPlanItems }: SelectionRules): Plan => {
  const required = Array.filter(cases, isFromTestPlan(testPlanItems));
  const added = Array.filter(cases, Predicate.not(isFromTestPlan(testPlanItems)));
  const [run, left] = Array.splitAt(added, Number.max(maxCases - required.length, 0));

  const notTested = Array.map(left, (planned) => {
    return {
      reason: OVER_THE_CAP,
      userStory: planned.userStory,
    };
  });

  return {
    cases: [...required, ...run],
    kind: 'cases',
    notTested,
  };
};

/**
 * Accepts the planner's finding that nothing is to test, unless the pull request's `## Test plan` section asks for a
 * case.
 */
const requireNothingToTest = (nothing: typeof NothingToTestSchema.Type, rules: SelectionRules): Result.Result<Plan, ToolFailed> => {
  return Option.match(Array.head(rules.testPlanItems), {
    onNone: () => {
      return Result.succeed(nothing);
    },
    onSome: (item) => {
      return Result.fail(planInvalid(`it finds nothing to test ("${nothing.reason}"), but the pull request's test plan asks for "${item}".`));
    },
  });
};

/**
 * Turns the planner's proposed cases into the plan of a run: every test plan item covered, ids unique, the cap applied.
 */
const requireProposedCases = (cases: readonly PlannedCase[], rules: SelectionRules): Result.Result<Plan, ToolFailed> => {
  const problem = Option.orElse(
    Option.map(uncoveredItem(cases, rules.testPlanItems), (item) => {
      return `no case covers the test plan item "${item}".`;
    }),
    () => {
      return Option.map(duplicateId(cases), (id) => {
        return `two cases share the id "${id}".`;
      });
    },
  );

  return Option.match(problem, {
    onNone: () => {
      return Result.succeed(applyCap(cases, rules));
    },
    onSome: (reason) => {
      return Result.fail(planInvalid(reason));
    },
  });
};

/**
 * Turns the planner's proposal into the plan of a run. Every item of the pull request's `## Test plan` section must
 * be covered by a case, so a pull request with a test plan is never "nothing to test"; ids must be unique. The cap
 * limits the cases the planner added, never those of the test plan.
 */
export const requireSelectedCases = (candidate: CandidatePlan, rules: SelectionRules): Result.Result<Plan, ToolFailed> => {
  return Match.value(candidate).pipe(
    Match.discriminatorsExhaustive('kind')({
      cases: ({ cases }) => {
        return requireProposedCases(cases, rules);
      },
      'nothing-to-test': (nothing) => {
        return requireNothingToTest(nothing, rules);
      },
    }),
  );
};
