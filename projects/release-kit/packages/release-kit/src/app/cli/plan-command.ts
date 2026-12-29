// @public-surface: part of release-kit's public surface, so a change here updates its docs in the same change.

import { Console, Effect, Schema } from 'effect';
import { Command } from 'effect/cli';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { reportSettings } from '#src/app/cli/settings-report.ts';
import { projectPlan } from '#src/features/plan/lib/project-plan.ts';
import { planSummary } from '#src/features/plan/model/plan-summary.ts';
import { ReleasePlanSchema } from '#src/features/plan/model/release-plan.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * Encodes a release plan as the JSON of the `plan` job's output.
 */
const encodePlan = Schema.encodeEffect(Schema.fromJsonString(ReleasePlanSchema));

/**
 * Plans the Project's releases and prints the plan's JSON, which also becomes the job's `plan` output, with the plan
 * and how each lane is approved in the job summary and a warning for each setting that drifted from what `setup` makes.
 */
const plan = Effect.fn('plan')(function* (flags: { readonly config: string }) {
  const runner = yield* Runner;
  const { config, plan: planned } = yield* projectPlan(flags.config);
  const json = yield* encodePlan(planned).pipe(Effect.orDie);

  yield* Console.log(json);
  yield* runner.output('plan', json);
  yield* runner.summary(planSummary(flags.config, planned));
  yield* reportSettings(config);
});

/**
 * `plan`: the release plan of the Project whose configuration `--config` names,
 * as JSON on standard output and as the job's `plan` output, with a summary.
 */
export const planCommand = Command.make(
  'plan',
  {
    config: configFlag,
  },
  plan,
).pipe(Command.withDescription("Plan the Project's releases and print the plan as JSON (also the job's `plan` output and summary)"));
