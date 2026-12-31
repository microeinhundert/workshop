import { Schema } from 'effect';

import { IssueSchema } from '#src/shared/model/github-reference.ts';
import { oneOf } from '#src/shared/model/one-of.ts';
import { readableItems, readableKey } from '#src/shared/model/readable.ts';

/**
 * A ticket of a stream, as it is stored.
 */
export const TicketSchema = Schema.Struct({
  issue: readableKey(IssueSchema),
  state: readableKey(oneOf(['done', 'waiting', 'working'])),
  title: readableKey(Schema.NonEmptyString),
});

/**
 * Tickets that end in one merge, as they are stored.
 */
export const StreamFieldsSchema = Schema.Struct({
  goal: readableKey(Schema.NonEmptyString),
  order: readableKey(Schema.Finite),
  tickets: readableItems(TicketSchema),
  title: readableKey(Schema.NonEmptyString),
});
