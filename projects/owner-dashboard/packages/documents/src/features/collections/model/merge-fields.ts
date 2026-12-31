import { Schema } from 'effect';

import { DocumentIdSchema } from '#src/shared/model/document-id.ts';
import { GithubReferenceSchema, PullRequestSchema } from '#src/shared/model/github-reference.ts';
import { MomentSchema } from '#src/shared/model/moment.ts';
import { oneOf } from '#src/shared/model/one-of.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';
import { TimeSpanSchema } from '#src/shared/model/time-span.ts';

/**
 * A pull request that only the owner merges, as it is stored.
 */
export const MergeFieldsSchema = Schema.Struct({
  after: readableKey(DocumentIdSchema),
  changedAt: readableKey(MomentSchema),
  expected: readableKey(TimeSpanSchema),
  kind: readableKey(oneOf(['change', 'release'])),
  links: readableItems(GithubReferenceSchema),
  order: readableKey(Schema.Finite),
  pullRequest: readableKey(PullRequestSchema),
  /**
   * A `merged` one is shown nowhere. It stays until another merge
   * is there, since a list with nothing in it reads as lost.
   */
  state: readableKey(oneOf(['merged', 'ready', 'waiting'])),
  ticked: readableKey(Schema.Boolean),
  title: readableKey(Schema.NonEmptyString),
  untested: readableItems(Schema.NonEmptyString),
  waits: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
});
