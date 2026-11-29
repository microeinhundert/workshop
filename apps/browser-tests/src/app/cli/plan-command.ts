import { Console, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { maxCasesFlag, modelFlag, pullRequestFlag } from '#src/app/cli/planning-flags.ts';
import { type PlanningOptions, planPullRequest } from '#src/features/plan/lib/planner.ts';
import { PlanJsonSchema } from '#src/features/plan/model/plan.ts';
import { PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { commandFailed } from '#src/shared/model/tool-failures.ts';

/**
 * Writes a plan as the JSON the command prints.
 */
const encodePlan = Schema.encodeEffect(PlanJsonSchema);

/**
 * What `plan` is started with: the pull request and how to plan it.
 */
interface PlanCommandOptions extends PlanningOptions {
  readonly pr: number;
}

/**
 * Plans the cases of a pull request and prints the plan; nothing runs.
 */
const plan = Effect.fn('plan')(
  function* ({ maxCases, model, pr }: PlanCommandOptions) {
    const pullRequests = yield* PullRequests;
    const pullRequest = yield* pullRequests.read(pr);

    const planned = yield* planPullRequest(pullRequest, {
      maxCases,
      model,
    });

    const json = yield* Effect.orDie(encodePlan(planned));

    yield* Console.log(json);
  },
  Effect.catchTag(['BadArgument', 'IllegalArgumentError', 'PlatformError'], commandFailed('plan')),
);

/**
 * `plan`: prints the test cases Claude would run for a pull request, as validated JSON, without running anything.
 */
export const planCommand = Command.make(
  'plan',
  {
    maxCases: maxCasesFlag,
    model: modelFlag,
    pr: pullRequestFlag,
  },
  plan,
).pipe(Command.withDescription('Print the test cases Claude plans for a pull request, without running them'));
