import { Schema } from 'effect';

import { OWNER_WORK_FIELDS } from '#src/features/collections/model/owner-work-fields.ts';
import { PullRequestSchema } from '#src/shared/model/github-reference.ts';
import { oneOf } from '#src/shared/model/one-of.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * A pull request that only the owner merges, as it is stored.
 */
export const MergeFieldsSchema = Schema.Struct({
  ...OWNER_WORK_FIELDS,
  kind: readableKey(oneOf(['change', 'release'])),
  pullRequest: readableKey(PullRequestSchema),
  /**
   * A `merged` one is shown nowhere. It stays until another merge
   * is there, since a list with nothing in it reads as lost.
   */
  state: readableKey(oneOf(['merged', 'ready', 'waiting'])),
  ticked: readableKey(Schema.Boolean),
  untested: readableItems(Schema.NonEmptyString),
});
