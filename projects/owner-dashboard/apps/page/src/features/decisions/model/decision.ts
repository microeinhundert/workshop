import { Schema } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * What was decided for the owner while they were away, as it is stored.
 */
export const DecisionFieldsSchema = Schema.Struct({
  at: readableKey(Schema.DateTimeUtcFromString),
  links: readableItems(GithubReferenceSchema),
  objected: readableKey(Schema.Boolean),
  text: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
});

/**
 * What was decided for the owner while they were away.
 */
export type Decision = ReadDocument<typeof DecisionFieldsSchema.Type>;
