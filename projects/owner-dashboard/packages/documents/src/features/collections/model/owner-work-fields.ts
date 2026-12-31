import { Schema } from 'effect';

import { DocumentIdSchema } from '#src/shared/model/document-id.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { MomentSchema } from '#src/shared/model/moment.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';
import { TimeSpanSchema } from '#src/shared/model/time-span.ts';

/**
 * What a merge and a task have in common, since only the owner does either:
 * where it stands in the line, what it waits for, and why it is theirs.
 */
export const OWNER_WORK_FIELDS = {
  after: readableKey(DocumentIdSchema),
  changedAt: readableKey(MomentSchema),
  expected: readableKey(TimeSpanSchema),
  links: readableItems(GithubReferenceSchema),
  order: readableKey(Schema.Finite),
  title: readableKey(Schema.NonEmptyString),
  waits: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
};
