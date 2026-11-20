import { Schema } from 'effect';

/**
 * The scenarios a case can be seeded with, by name.
 */
export const ScenarioNameSchema = Schema.Literals(['completed-generation']);

/**
 * The name of a scenario.
 */
export type ScenarioName = typeof ScenarioNameSchema.Type;
