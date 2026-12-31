import { Schema } from 'effect';

import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { MomentSchema } from '#src/shared/model/moment.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * Something that happened, as it is stored.
 */
export const LogFieldsSchema = Schema.Struct({
  at: readableKey(MomentSchema),
  links: readableItems(GithubReferenceSchema),
  text: readableKey(Schema.NonEmptyString),
});
