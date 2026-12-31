import { StreamFieldsSchema, TicketSchema, type TicketState } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, HashMap, Option, Schema, Struct } from 'effect';

import type { Correction } from '#src/features/comparing/model/correction.ts';
import { type GithubRecord, type GithubRecords, type GithubState, isOpen, isTaken } from '#src/features/comparing/model/github-record.ts';
import { type SavedDocument, targetOf } from '#src/features/comparing/model/saved-documents.ts';

/**
 * Reads a stream as the page does.
 */
const readStream = Schema.decodeOption(StreamFieldsSchema);

/**
 * Reads a ticket as the page does.
 */
const readTicket = Schema.decodeOption(TicketSchema);

/**
 * The tickets of a stream as they are stored, each with whatever else its writer put there.
 */
const StoredTicketsSchema = Schema.Struct({
  tickets: Schema.Array(Schema.JsonObject),
});

/**
 * Reads the tickets of a stream as they are stored.
 */
const readStoredTickets = Schema.decodeUnknownOption(StoredTicketsSchema);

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
 * How far an issue is.
 */
interface Progress {
  readonly issue: number;
  readonly state: TicketState;
}

/**
 * A ticket as it is stored, with how far it is by GitHub where the page says something else.
 */
interface JudgedTicket {
  readonly progress: Option.Option<Progress>;
  readonly ticket: Schema.JsonObject;
}

/**
 * How far a ticket is by GitHub; none where the page says the same, or one of both cannot be read.
 */
const otherProgress = (ticket: Schema.JsonObject, records: GithubRecords): Option.Option<Progress> => {
  return Option.gen(function* () {
    const { issue, state } = yield* readTicket(ticket);
    const { number } = yield* issue;
    const record = yield* HashMap.get(records, number);

    const progress = {
      issue: number,
      state: progressOf(record),
    };

    return yield* Option.liftPredicate(progress, (now) => {
      return !Option.contains(state, now.state);
    });
  });
};

/**
 * The ticket as it is to be stored.
 */
const corrected = ({ progress, ticket }: JudgedTicket): Schema.JsonObject => {
  return Option.match(progress, {
    onNone: Function.constant(ticket),
    onSome: ({ state }) => {
      return Struct.assign(ticket, {
        state,
      });
    },
  });
};

/**
 * What is wrong with a ticket, in words; none where it is right.
 */
const wordsOf = ({ progress }: JudgedTicket): Option.Option<string> => {
  return Option.map(progress, ({ issue, state }) => {
    return `issue ${issue} is ${state}`;
  });
};

/**
 * Puts the tickets of one stream right with one write; none where they are.
 */
const streamCorrection = (stream: SavedDocument, records: GithubRecords): Option.Option<Correction> => {
  const tickets = Option.match(readStoredTickets(stream.data), {
    onNone: Array.empty,
    onSome: (stored): readonly JudgedTicket[] => {
      return Array.map(stored.tickets, (ticket) => {
        return {
          progress: otherProgress(ticket, records),
          ticket,
        };
      });
    },
  });

  const wrong = Array.getSomes(Array.map(tickets, wordsOf));

  if (Array.isReadonlyArrayEmpty(wrong)) {
    return Option.none();
  }

  const target = targetOf('streams', stream);

  return Option.some({
    found: `${target.path} is out of date: ${Array.join(wrong, ', ')}.`,
    writes: [
      {
        ...target,
        data: {
          tickets: Array.map(tickets, corrected),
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
  return Array.flatMap(streams, ({ data }) => {
    const tickets = Option.match(readStream(data), {
      onNone: Array.empty,
      onSome: ({ tickets: read }) => {
        return read;
      },
    });

    return Array.getSomes(
      Array.map(tickets, ({ issue }) => {
        return Option.map(issue, ({ number }) => {
          return number;
        });
      }),
    );
  });
};
