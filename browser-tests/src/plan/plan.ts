import { Schema } from 'effect';

import { BflBehaviourSchema } from '#src/bfl/bfl-behaviour.ts';
import { StepsSchema } from '#src/results/manifest.ts';
import { ScenarioSchema } from '#src/scenarios/scenario.ts';

/**
 * A case of a plan: one user story to run in the browser, with the state to seed, how the fake BFL behaves and the
 * steps with their expected outcomes.
 */
export const PlannedCaseSchema = Schema.Struct({
  bflBehaviour: BflBehaviourSchema.annotate({
    description:
      'How the fake BFL treats generations while the steps run: success, pending, failed, moderated, insufficient-credits (submissions are refused), or invalid-key (the case enters the key "invalid-bfl-test-key", which BFL rejects).',
  }),
  id: Schema.String.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u, { message: 'Expected a lowercase kebab-case id' })).annotate({
    description: 'A short kebab-case name of the case, unique in the plan, used as a file name.',
  }),
  scenario: ScenarioSchema,
  seededState: Schema.NonEmptyString.annotate({ description: 'One sentence that tells a reader of the report what state the case starts from.' }),
  steps: StepsSchema.annotate({ description: 'What the user does, step by step, each with what the app is expected to show.' }),
  testPlanItem: Schema.OptionFromOptionalKey(Schema.String).annotate({
    description: 'When the case covers an item of the pull request\'s "## Test plan" section: that item, copied character for character. Omit it for a case you added.',
  }),
  userStory: Schema.NonEmptyString.annotate({ description: 'The user story the case covers: "As a …, I …, so that …".' }),
  usesOneOffBuilder: Schema.Boolean.annotate({
    description: "True only when the case needs a state no catalogue builder covers, which its spec will seed through the app's own tools after the scenario ran.",
  }),
});

/**
 * A case of a plan.
 */
export type PlannedCase = typeof PlannedCaseSchema.Type;

/**
 * A plan for a pull request without a user-visible change: nothing runs, and the reason says why.
 */
const NothingToTestSchema = Schema.Struct({
  kind: Schema.Literal('nothing-to-test'),
  reason: Schema.NonEmptyString.annotate({ description: 'Why the pull request changes nothing a user can see in the browser.' }),
});

/**
 * What the planner proposes for a pull request: every case worth running, the most important first, or the finding
 * that nothing is to test. The cap is applied afterwards (`selectCases`).
 */
export const CandidatePlanSchema = Schema.Union([
  NothingToTestSchema,
  Schema.Struct({
    cases: Schema.Array(PlannedCaseSchema).check(Schema.isMinLength(1)).annotate({ description: 'Every case worth running, the most important first.' }),
    kind: Schema.Literal('cases'),
  }),
]);

/**
 * What the planner proposes for a pull request.
 */
export type CandidatePlan = typeof CandidatePlanSchema.Type;

/**
 * A case that was planned and is not run, with the reason.
 */
const NotTestedSchema = Schema.Struct({ reason: Schema.NonEmptyString, userStory: Schema.NonEmptyString });

/**
 * The plan of a run: the cases it executes and the planned cases it leaves out, or the finding that nothing is to
 * test.
 */
export const PlanSchema = Schema.Union([
  NothingToTestSchema,
  Schema.Struct({ cases: Schema.Array(PlannedCaseSchema).check(Schema.isMinLength(1)), kind: Schema.Literal('cases'), notTested: Schema.Array(NotTestedSchema) }),
]);

/**
 * The plan of a run.
 */
export type Plan = typeof PlanSchema.Type;

/**
 * A plan as the JSON text the `plan` command prints.
 */
export const PlanJsonSchema = Schema.fromJsonString(PlanSchema);
