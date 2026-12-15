import { Schema } from 'effect';

/**
 * The required checks' file, relative to the repository root.
 */
export const REQUIRED_CHECKS_FILE = 'packages/agent-kit/data/required-checks.json';

/**
 * The required checks' file: the names of the checks a pull request needs before the agent may merge it.
 */
export const RequiredChecksSchema = Schema.Struct({
  names: Schema.Array(Schema.String),
});

/**
 * Decodes the required checks' file as the typed JSON import of the merge gate holds it.
 */
export const decodeRequiredChecks = Schema.decodeEffect(RequiredChecksSchema);

/**
 * Decodes the text of the required checks' file.
 */
export const decodeRequiredChecksText = Schema.decodeEffect(Schema.fromJsonString(RequiredChecksSchema));
