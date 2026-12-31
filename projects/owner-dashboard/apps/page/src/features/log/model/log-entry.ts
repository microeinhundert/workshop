import { Schema } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * Something that happened, as it is stored.
 */
export const LogFieldsSchema = Schema.Struct({
  at: readableKey(Schema.DateTimeUtcFromString),
  links: readableItems(GithubReferenceSchema),
  text: readableKey(Schema.NonEmptyString),
});

/**
 * Something that happened.
 */
export type LogEntry = ReadDocument<typeof LogFieldsSchema.Type>;
