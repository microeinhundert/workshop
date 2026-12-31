import { Option, Predicate, Schema } from 'effect';

import { OWNER_WORK_FIELDS } from '#src/features/collections/model/owner-work-fields.ts';
import { oneOf } from '#src/shared/model/one-of.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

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
  ...OWNER_WORK_FIELDS,
  group: readableKey(oneOf(['any', 'later', 'now'])),
  holds: readableKey(Schema.NonEmptyString),
  more: readableKey(Schema.NonEmptyString),
  note: readableKey(Schema.NonEmptyString),
  status: readableKey(oneOf(['done', 'open'])),
  steps: readableItems(TaskStepSchema),
});

/**
 * Whether the fields of a task say only that the owner has not done it yet, which every task does at first.
 */
export const isUntouchedTask = (fields: Schema.JsonObject): boolean => {
  return fields.status === 'open' && !Predicate.hasProperty(fields, 'changedAt');
};

/**
 * Whether the owner has done it.
 */
export const isDone = ({ status }: Pick<typeof TaskFieldsSchema.Type, 'status'>): boolean => {
  return Option.contains(status, 'done');
};
