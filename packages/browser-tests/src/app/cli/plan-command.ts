import { answering } from '@microeinhundert/effect-kit';
import { Console, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { planningFlags, planningOptions } from '#src/app/cli/planning-flags.ts';
import { planPullRequest } from '#src/features/plan/lib/planner.ts';
import { PlanJsonSchema } from '#src/features/plan/model/plan.ts';
import { PullRequests } from '#src/features/pull-request/api/github-pull-requests.ts';
import { commandFailed } from '#src/shared/model/command-failed.ts';

/**
 * Writes a plan as the JSON text the command prints.
 */
const encodePlan = Schema.encodeEffect(PlanJsonSchema);

/**
 * `plan <url> --pr <n>`: prints, as JSON, the cases Claude would run for a pull request, and runs nothing. It needs
 * `ANTHROPIC_API_KEY` and a `gh` login or `GH_TOKEN`; Claude reads the working directory as the checkout.
 */
export const planCommand = Command.make(
  'plan',
  planningFlags,
  Effect.fn('planCommand')(
    function* ({ pr, ...request }) {
      const pullRequests = yield* PullRequests;
      const options = yield* planningOptions(request);
      const pullRequest = yield* pullRequests.read(pr);
      const planned = yield* planPullRequest(pullRequest, options);
      const json = yield* encodePlan(planned);

      yield* Console.log(json);
    },
    Effect.catchTag(['PlatformError', 'SchemaError'], commandFailed('plan')),
    answering,
  ),
).pipe(Command.withDescription('Print the test cases Claude plans for a pull request, without running them'));
