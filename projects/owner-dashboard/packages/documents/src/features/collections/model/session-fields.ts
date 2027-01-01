import { Schema } from 'effect';

import { DocumentIdSchema } from '#src/shared/model/document-id.ts';
import { GithubReferenceSchema } from '#src/shared/model/github-reference.ts';
import { MomentSchema } from '#src/shared/model/moment.ts';
import { oneOf } from '#src/shared/model/one-of.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * How many minutes such a session usually takes: from one to those of a week, since any other number is a slip.
 */
const UsualMinutes = Schema.Finite.check(
  Schema.isBetween({
    maximum: 10_080,
    minimum: 1,
  }),
);

/**
 * A session of an agent, as it is stored.
 */
export const SessionFieldsSchema = Schema.Struct({
  activeAt: readableKey(MomentSchema),
  after: readableItems(DocumentIdSchema),
  doing: readableKey(Schema.NonEmptyString),
  engine: readableKey(Schema.Boolean),
  health: readableKey(oneOf(['ok', 'stuck'])),
  healthNote: readableKey(Schema.NonEmptyString),
  lane: readableKey(oneOf(['beside', 'engine'])),
  links: readableItems(GithubReferenceSchema),
  note: readableKey(Schema.NonEmptyString),
  order: readableKey(Schema.Finite),
  reportedAt: readableKey(MomentSchema),
  sidebar: readableKey(Schema.NonEmptyString),
  startedAt: readableKey(MomentSchema),
  state: readableKey(oneOf(['done', 'queued', 'working'])),
  stream: readableKey(DocumentIdSchema),
  // oxlint-disable-next-line unicorn/no-thenable -- The stored name, and a session is never awaited.
  then: readableKey(Schema.NonEmptyString),
  title: readableKey(Schema.NonEmptyString),
  usual: readableKey(UsualMinutes),
});
