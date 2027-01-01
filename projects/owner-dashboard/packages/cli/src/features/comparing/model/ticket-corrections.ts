import { TicketSchema, type TicketState } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, HashMap, Option, Schema, Struct } from 'effect';

import type { Correction } from '#src/features/comparing/model/correction.ts';
import { type GithubRecord, type GithubRecords, type GithubState, isOpen, isTaken } from '#src/features/comparing/model/github-record.ts';
import { type SavedDocument, targetOf } from '#src/features/comparing/model/saved-documents.ts';

/**
 * Reads the tickets of a stream as they are stored.
 */
const readStoredTickets = Schema.decodeUnknownOption(
  Schema.Struct({
    tickets: Schema.Array(Schema.Json),
  }),
);

/**
 * Reads what else a writer put into a ticket, too.
 */
const readStoredTicket = Schema.decodeUnknownOption(Schema.JsonObject);

/**
 * Reads a ticket as the page does.
 */
const readTicket = Schema.decodeOption(TicketSchema);

/**
 * A stored ticket with the issue it names.
 */
interface NamedTicket {
  readonly number: number;
  readonly state: Option.Option<string>;
  readonly stored: Schema.JsonObject;
}

/**
 * A ticket of which GitHub says something else than the page, as it is to be stored.
 */
interface OutdatedTicket {
  readonly found: string;
  readonly ticket: Schema.JsonObject;
}

/**
 * What a stream holds in its list of tickets, whether it can be read or not.
 */
const storedTickets = ({ data }: SavedDocument): readonly Schema.Json[] => {
  return Option.match(readStoredTickets(data), {
    onNone: Array.empty,
    onSome: ({ tickets }) => {
      return tickets;
    },
  });
};

/**
 * A stored ticket with the issue it names; none where that cannot be read.
 */
const namedTicket = (ticket: Schema.Json): Option.Option<NamedTicket> => {
  return Option.gen(function* () {
    const stored = yield* readStoredTicket(ticket);
    const { issue, state } = yield* readTicket(stored);
    const { number } = yield* issue;

    return {
      number,
      state,
      stored,
    };
  });
};

/**
 * How far an issue is, in the words of the page.
 */
const progressOf = (record: GithubRecord): TicketState => {
  if (!isOpen(record)) {
    return 'done';
  }

  if (isTaken(record)) {
    return 'working';
  }

  return 'waiting';
};

/**
 * What is wrong with a ticket by GitHub; none where the page says the same, or one of both cannot be read.
 */
const outdatedTicket = (ticket: Schema.Json, records: GithubRecords): Option.Option<OutdatedTicket> => {
  return Option.gen(function* () {
    const { number, state, stored } = yield* namedTicket(ticket);
    const progress = progressOf(yield* HashMap.get(records, number));

    if (Option.contains(state, progress)) {
      return yield* Option.none();
    }

    return {
      found: `issue ${number} is ${progress}`,
      ticket: Struct.assign(stored, {
        state: progress,
      }),
    };
  });
};

/**
 * Puts the tickets of one stream right with one write; none where they are.
 */
const streamCorrection = (stream: SavedDocument, records: GithubRecords): Option.Option<Correction> => {
  const tickets = storedTickets(stream);

  const outdated = Array.map(tickets, (ticket) => {
    return outdatedTicket(ticket, records);
  });

  const found = Array.map(Array.getSomes(outdated), Struct.get('found'));

  if (Array.isReadonlyArrayEmpty(found)) {
    return Option.none();
  }

  const target = targetOf('streams', stream);

  return Option.some({
    found: `${target.path} is out of date: ${Array.join(found, ', ')}.`,
    writes: [
      {
        ...target,
        data: {
          tickets: Array.zipWith(tickets, outdated, (stored, corrected) => {
            return Option.match(corrected, {
              onNone: Function.constant(stored),
              onSome: ({ ticket }): Schema.Json => {
                return ticket;
              },
            });
          }),
        },
        op: 'update',
      },
    ],
  });
};

/**
 * What the tickets of the streams say otherwise than GitHub.
 */
export const ticketCorrections = (streams: readonly SavedDocument[], { records }: GithubState): readonly Correction[] => {
  return Array.getSomes(
    Array.map(streams, (stream) => {
      return streamCorrection(stream, records);
    }),
  );
};

/**
 * The numbers GitHub is asked about for the tickets.
 */
export const ticketNumbers = (streams: readonly SavedDocument[]): readonly number[] => {
  const tickets = Array.map(Array.flatMap(streams, storedTickets), namedTicket);

  return Array.map(Array.getSomes(tickets), Struct.get('number'));
};
