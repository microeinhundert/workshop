import { Schema, SchemaTransformation } from 'effect';

import { BflBehaviourSchema } from '#src/features/bfl/model/bfl-behaviour.ts';
import { CaseIdSchema } from '#src/features/plan/model/case-id.ts';
import { NothingToTestSchema, NotTestedSchema, StepsSchema } from '#src/features/results/model/manifest.ts';
import { ScenarioSchema } from '#src/features/scenarios/model/scenario.ts';

/**
 * A case of a plan: one user story to run in the browser, with the state to seed, how the fake BFL behaves and the
 * steps with their expected outcomes.
 */
export const PlannedCaseSchema = Schema.Struct({
  bflBehaviour: BflBehaviourSchema.annotate({
    description: 'How the fake BFL treats generations while the steps run: success, pending, failed, moderated, insufficient-credits (submissions are refused), or invalid-key (the case enters the key "invalid-bfl-test-key", which BFL rejects).',
  }),
  id: CaseIdSchema.annotate({
    description: 'A short kebab-case name of the case, unique in the plan, used as a file name.',
  }),
  scenario: ScenarioSchema,
  seededState: Schema.NonEmptyString.annotate({
    description: 'One sentence that tells a reader of the report what state the case starts from.',
  }),
  steps: StepsSchema.annotate({
    description: 'What the user does, step by step, each with what the app is expected to show.',
  }),
  // The description sits on the encoded side, which the JSON Schema Claude answers in is generated from.
  testPlanItem: Schema.OptionFromOptionalKey(
    Schema.String.annotate({
      description: 'When the case covers an item of the pull request\'s "## Test plan" section: that item, copied character for character. Null for a case you added.',
    }),
  ),
  userStory: Schema.NonEmptyString.annotate({
    description: 'The user story the case covers: "As a …, I …, so that …".',
  }),
  usesOneOffBuilder: Schema.Boolean.annotate({
    description: "True only when the case needs a state no catalogue builder covers, which its spec will seed through the app's own tools after the scenario ran.",
  }),
});

/**
 * A case of a plan.
 */
export type PlannedCase = typeof PlannedCaseSchema.Type;

/**
 * The cases the planner proposes, every one worth running, the most important first.
 */
const ProposedCasesSchema = Schema.Struct({
  cases: Schema.Array(PlannedCaseSchema).check(Schema.isMinLength(1)),
  kind: Schema.Literal('cases'),
});

/**
 * Claude's answer that nothing is to test, read as the plan that says so.
 */
const NothingToTestAnswerSchema = Schema.Struct({
  nothingToTest: Schema.NonEmptyString.annotate({
    description: 'Why the pull request changes nothing a user can see in the browser.',
  }),
}).pipe(
  Schema.decodeTo(
    Schema.toType(NothingToTestSchema),
    SchemaTransformation.transform({
      decode: ({ nothingToTest }) => {
        return NothingToTestSchema.make({
          kind: 'nothing-to-test',
          reason: nothingToTest,
        });
      },
      encode: ({ reason }) => {
        return {
          nothingToTest: reason,
        };
      },
    }),
  ),
);

/**
 * Claude's answer with cases, read as the plan that proposes them.
 */
const CasesAnswerSchema = Schema.Struct({
  cases: ProposedCasesSchema.fields.cases.annotate({
    description: 'Every case worth running, the most important first.',
  }),
}).pipe(
  Schema.decodeTo(
    Schema.toType(ProposedCasesSchema),
    SchemaTransformation.transform({
      decode: ({ cases }) => {
        return ProposedCasesSchema.make({
          cases,
          kind: 'cases',
        });
      },
      encode: ({ cases }) => {
        return {
          cases,
        };
      },
    }),
  ),
);

/**
 * What the planner proposes for a pull request: every case worth running, the most important first, or the finding
 * that nothing is to test. The cap is applied afterwards (`requireSelectedCases`). Claude answers each branch under a key of
 * its own (`cases` or `nothingToTest`) rather than a shared `kind`: structured output fixes the keys of each branch
 * in their order, so a key two branches hold at different places would let Claude's first key commit it to the wrong
 * branch.
 */
export const CandidatePlanSchema = Schema.Union([NothingToTestAnswerSchema, CasesAnswerSchema]);

/**
 * What the planner proposes for a pull request.
 */
export type CandidatePlan = typeof CandidatePlanSchema.Type;

/**
 * The plan of a run that tests something: the cases it executes and the planned cases it leaves out.
 */
const CasesPlanSchema = Schema.Struct({
  ...ProposedCasesSchema.fields,
  notTested: Schema.Array(NotTestedSchema),
});

/**
 * The plan of a run that tests something.
 */
export type CasesPlan = typeof CasesPlanSchema.Type;

/**
 * The plan of a run: the cases it executes and the planned cases it leaves out, or the finding that nothing is to
 * test.
 */
const PlanSchema = Schema.Union([NothingToTestSchema, CasesPlanSchema]);

/**
 * The plan of a run.
 */
export type Plan = typeof PlanSchema.Type;

/**
 * A plan as the JSON text the `plan` command prints.
 */
export const PlanJsonSchema = Schema.fromJsonString(PlanSchema);
