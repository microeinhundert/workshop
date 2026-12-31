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
type Progress = 'done' | 'waiting' | 'working';

/**
 * How far a ticket is.
 */
export const progressOf = ({ state }: Ticket): Progress => {
  return Match.value(Option.getOrElse(state, Function.constant('waiting'))).pipe(Match.when('done', Function.constant<Progress>('done')), Match.when('working', Function.constant<Progress>('working')), Match.orElse(Function.constant<Progress>('waiting')));
};

/**
 * How far a ticket is, in the words of a reader.
 */
export const progressWords = (ticket: Ticket): string => {
  return Match.value(progressOf(ticket)).pipe(Match.when('done', Function.constant('Done')), Match.when('working', Function.constant('In work')), Match.when('waiting', Function.constant('To do')), Match.exhaustive);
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
