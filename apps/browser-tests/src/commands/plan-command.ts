import { Console, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { maxCasesFlag, modelFlag, pullRequestFlag } from '#src/commands/planning-flags.ts';
import { PlanJsonSchema } from '#src/plan/plan.ts';
import { type PlanningOptions, planPullRequest } from '#src/plan/planner.ts';
import { PullRequests } from '#src/pull-request/pull-requests.ts';
import { commandFailed } from '#src/tools/tool-failed.ts';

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
