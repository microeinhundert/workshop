import type { StepProgress } from '@microeinhundert/flow-map';
import type { StreamFieldsSchema, TicketSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, Match, Option } from 'effect';

import type { ReadDocument } from '#src/shared/model/document-store.ts';

/**
 * A ticket of a stream.
 */
export type Ticket = typeof TicketSchema.Type;

/**
 * Tickets that end in one merge.
 */
export type WorkStream = ReadDocument<typeof StreamFieldsSchema.Type>;

/**
 * How far a ticket is. One whose state cannot be read is still to do.
 */
export const progressOf = ({ state }: Ticket): StepProgress => {
  return Match.value(Option.getOrElse(state, Function.constant('waiting'))).pipe(
    Match.when('done', Function.constant<StepProgress>('done')),
    Match.when('working', Function.constant<StepProgress>('active')),
    Match.orElse(Function.constant<StepProgress>('open')),
  );
};

/**
 * How far a ticket is, in the words of a reader.
 */
export const progressWords = (ticket: Ticket): string => {
  return Match.value(progressOf(ticket)).pipe(Match.when('done', Function.constant('Done')), Match.when('active', Function.constant('In work')), Match.when('open', Function.constant('To do')), Match.exhaustive);
};

/**
 * How many tickets of a stream are done.
 */
export const doneCount = ({ tickets }: WorkStream): number => {
  return Array.filter(tickets, (ticket) => {
    return progressOf(ticket) === 'done';
  }).length;
};

/**
 * What a ticket is called.
 */
export const ticketName = ({ title }: Ticket): string => {
  return Option.getOrElse(title, Function.constant('A ticket without a title'));
};

/**
 * What a stream is called.
 */
export const streamName = ({ title }: WorkStream): string => {
  return Option.getOrElse(title, Function.constant('A stream without a title'));
};
