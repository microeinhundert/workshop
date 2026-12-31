import { Function, Option, Schema } from 'effect';

import { DocumentIdSchema, type ReadDocument } from '#src/shared/model/document-store.ts';
import { PullRequestSchema } from '#src/shared/model/github-reference.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';
import { TimeSpanSchema } from '#src/shared/model/time-span.ts';

/**
 * A pull request that only the owner merges, as it is stored.
 */
export const MergeFieldsSchema = Schema.Struct({
  after: readableKey(DocumentIdSchema),
  expected: readableKey(TimeSpanSchema),
  kind: readableKey(Schema.String),
  order: readableKey(Schema.Finite),
  pullRequest: readableKey(PullRequestSchema),
  state: readableKey(Schema.String),
  ticked: readableKey(Schema.Boolean),
  title: readableKey(Schema.NonEmptyString),
  untested: readableItems(Schema.NonEmptyString),
  waits: readableKey(Schema.NonEmptyString),
  why: readableKey(Schema.NonEmptyString),
});

/**
 * A pull request that only the owner merges.
 */
export type Merge = ReadDocument<typeof MergeFieldsSchema.Type>;

/**
 * Whether it publishes a new version.
 */
export const isRelease = ({ kind }: Merge): boolean => {
  return Option.contains(kind, 'release');
};

/**
 * Whether the owner can merge it now.
 */
export const isReady = ({ state }: Merge): boolean => {
  return Option.contains(state, 'ready');
};

/**
 * Whether the owner says that they merged it. A session checks that and takes it from the list.
 */
export const isTicked = ({ ticked }: Merge): boolean => {
  return Option.getOrElse(ticked, Function.constFalse);
};

/**
 * What a merge is called.
 */
export const mergeName = ({ title }: Merge): string => {
  return Option.getOrElse(title, Function.constant('A pull request without a title'));
};
