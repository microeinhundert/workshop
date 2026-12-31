import { Array, Function, Option, Schema } from 'effect';

import { DocumentIdSchema, type ReadDocument } from '#src/shared/model/document-store.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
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
  changedAt: readableKey(Schema.DateTimeUtcFromString),
  expected: readableKey(TimeSpanSchema),
  group: readableKey(Schema.String),
  holds: readableKey(Schema.NonEmptyString),
  links: readableItems(GithubReferenceSchema),
  more: readableKey(Schema.NonEmptyString),
  note: readableKey(Schema.NonEmptyString),
  order: readableKey(Schema.Finite),
  status: readableKey(Schema.String),
  steps: readableItems(TaskStepSchema),
  title: readableKey(Schema.NonEmptyString),
  waits: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
});

/**
 * What only the owner can do beside a merge.
 */
export type Task = ReadDocument<typeof TaskFieldsSchema.Type>;

/**
 * Whether the owner has done it.
 */
export const isDone = ({ status }: Task): boolean => {
  return Option.contains(status, 'done');
};

/**
 * What a task is called.
 */
export const taskName = ({ title }: Task): string => {
  return Option.getOrElse(title, Function.constant('A step without a title'));
};

/**
 * How many commands its steps hold.
 */
export const commandCount = ({ steps }: Task): number => {
  return Array.flatMap(steps, ({ code }) => {
    return code;
  }).length;
};
