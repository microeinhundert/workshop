import { Schema } from 'effect';

/**
 * Most generations one builder seeds, which keeps a seeding short and the library on one page. A scenario seeds more by
 * listing several entries, as `GRID_LIBRARY` of `e2e-flows.ts` does for 36 images.
 */
const MAX_GENERATIONS = 6;

/**
 * A whole number from a minimum up to the most generations one builder seeds.
 */
const generationCount = (minimum: number) => {
  return Schema.Int.check(
    Schema.isBetween({
      maximum: MAX_GENERATIONS,
      minimum,
    }),
  );
};

/**
 * One step of a scenario: a builder of the catalogue with its parameters. Each builder writes its state through the
 * app's own tools, as the signed-in local user, so the state is one the app could really have produced.
 */
const ScenarioStepSchema = Schema.Union([
  Schema.Struct({
    builder: Schema.Literal('connected-key'),
  }).annotate({
    description: 'The user has a connected BFL key and nothing else.',
  }),
  Schema.Struct({
    builder: Schema.Literal('empty-library'),
  }).annotate({
    description: 'The user has no generations: the library shows its empty state. Seeds nothing; names the state.',
  }),
  Schema.Struct({
    builder: Schema.Literal('completed-generations'),
    count: generationCount(1),
  }).annotate({
    description: `The user has a connected key and "count" (1 to ${MAX_GENERATIONS}) completed generations, each a draft of its own with a stored result image.`,
  }),
  Schema.Struct({
    builder: Schema.Literal('group-in-progress'),
    size: generationCount(2),
  }).annotate({
    description: `The user has a connected key and one generation group of "size" (2 to ${MAX_GENERATIONS}) images whose members BFL has accepted and not finished.`,
  }),
  Schema.Struct({
    builder: Schema.Literal('failed-generation'),
  }).annotate({
    description: 'The user has a connected key and one generation that BFL accepted and then failed.',
  }),
]);

/**
 * One step of a scenario.
 */
export type ScenarioStep = typeof ScenarioStepSchema.Type;

/**
 * The state a case starts from: the builders that seed it, run in order on an empty Site. An empty scenario is a
 * signed-in user without a key or generations.
 */
export const ScenarioSchema = Schema.Array(ScenarioStepSchema).annotate({
  description: 'The builders that seed the state the case starts from, run in order on an empty Site. Empty for a signed-in user without a key or generations.',
});

/**
 * The state a case starts from.
 */
export type Scenario = typeof ScenarioSchema.Type;

/**
 * A scenario as JSON text, as it travels in an environment variable or a command-line flag.
 */
export const ScenarioJsonSchema = Schema.fromJsonString(ScenarioSchema);
