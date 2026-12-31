import { Predicate, Schema } from 'effect';

import { DocumentIdSchema } from '#src/shared/model/document-id.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { MomentSchema } from '#src/shared/model/moment.ts';
import { oneOf } from '#src/shared/model/one-of.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';
import { TimeSpanSchema } from '#src/shared/model/time-span.ts';

/**
 * One step of a task, with its commands.
 */
const TaskStepSchema = Schema.Struct({
  code: readableItems(Schema.NonEmptyString),
  text: readableKey(Schema.String),
});

/**
 * What only the owner can do beside a merge, as it is stored.
 */
export const TaskFieldsSchema = Schema.Struct({
  after: readableKey(DocumentIdSchema),
  changedAt: readableKey(MomentSchema),
  expected: readableKey(TimeSpanSchema),
  group: readableKey(oneOf(['any', 'later', 'now'])),
  holds: readableKey(Schema.NonEmptyString),
  links: readableItems(GithubReferenceSchema),
  more: readableKey(Schema.NonEmptyString),
  note: readableKey(Schema.NonEmptyString),
  order: readableKey(Schema.Finite),
  status: readableKey(oneOf(['done', 'open'])),
  steps: readableItems(TaskStepSchema),
  title: readableKey(Schema.NonEmptyString),
  waits: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
});

/**
 * Whether the fields of a task say only that the owner has not done it yet, which every task does at first.
 */
export const isUntouchedTask = (fields: Schema.JsonObject): boolean => {
  return fields.status === 'open' && !Predicate.hasProperty(fields, 'changedAt');
};
