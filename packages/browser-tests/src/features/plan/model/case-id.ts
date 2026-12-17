import { Schema } from 'effect';

/**
 * The id of a planned case: a short lowercase kebab-case name, unique in its plan, that names the case's spec and
 * result files.
 */
export const CaseIdSchema = Schema.String.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u, {
    message: 'Expected a lowercase kebab-case id',
  }),
).pipe(Schema.brand('CaseId'));

/**
 * The id of a planned case.
 */
export type CaseId = typeof CaseIdSchema.Type;
