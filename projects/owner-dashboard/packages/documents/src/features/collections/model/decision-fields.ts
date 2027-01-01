import { Schema } from 'effect';

import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { MomentSchema } from '#src/shared/model/moment.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * What was decided for the owner while they were away, as it is stored.
 */
export const DecisionFieldsSchema = Schema.Struct({
  at: readableKey(MomentSchema),
  links: readableItems(GithubReferenceSchema),
  objected: readableKey(Schema.Boolean),
  objectedAt: readableKey(MomentSchema),
  text: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
});
