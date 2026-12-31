import { StreamFieldsSchema, TicketSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, HashMap, Option, Schema, Struct } from 'effect';

import type { Correction } from '#src/features/comparing/model/correction.ts';
import { type GithubRecord, GithubRecordSchema, type GithubState, type IssueRecord } from '#src/features/comparing/model/github-record.ts';
import type { SavedDocument } from '#src/features/comparing/model/saved-documents.ts';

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
 * The label of a ticket that a session has taken.
 */
const TAKEN = 'in-progress';

/**
 * Whether a record is an issue that a session has taken.
 */
const isTaken = (record: GithubRecord): record is IssueRecord => {
  return (
    GithubRecordSchema.guards.Issue(record) &&
    Array.some(record.labels.nodes, ({ name }) => {
      return name === TAKEN;
    })
  );
};

/**
 * How far an issue is, in the words of the page.
 */
const progressOf = (record: GithubRecord): 'done' | 'waiting' | 'working' => {
  if (record.state !== 'OPEN') {
    return 'done';
  }

  if (isTaken(record)) {
    return 'working';
  }

  return 'waiting';
};

/**
 * A ticket as it is stored, with how far it is by GitHub where the page says something else.
 */
interface JudgedTicket {
  readonly progress: Option.Option<string>;
  readonly ticket: Schema.JsonObject;
}

/**
 * How far a ticket is by GitHub; none where the page says the same, or one of both cannot be read.
 */
const otherProgress = (ticket: Schema.JsonObject, records: GithubState['records']) => {
  return Option.gen(function* () {
    const { issue, state } = yield* readTicket(ticket);
    const { number } = yield* issue;
    const record = yield* HashMap.get(records, number);

    return yield* Option.liftPredicate(progressOf(record), (now) => {
      return !Option.contains(state, now);
    });
  });
};

/**
 * The ticket as it is to be stored.
 */
const corrected = ({ progress, ticket }: JudgedTicket): Schema.JsonObject => {
  return Option.match(progress, {
    onNone: Function.constant(ticket),
    onSome: (state) => {
      return Struct.assign(ticket, {
        state,
      });
    },
  });
};

/**
 * What is wrong with a ticket, in words; none where it is right.
 */
const wordsOf = ({ progress, ticket }: JudgedTicket): Option.Option<string> => {
  return Option.gen(function* () {
    const { issue } = yield* readTicket(ticket);
    const { number } = yield* issue;
    const state = yield* progress;

    return `issue ${number} is ${state}`;
  });
};

/**
 * Puts the tickets of one stream right with one write; none where they are.
 */
const streamCorrection = ({ data, id, version }: SavedDocument, records: GithubState['records']): Option.Option<Correction> => {
  const tickets = Option.match(readStoredTickets(data), {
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

  return Option.some({
    found: `streams/${id} is out of date: ${Array.join(wrong, ', ')}.`,
    writes: [
      {
        data: {
          tickets: Array.map(tickets, corrected),
        },
        ifVersion: version,
        op: 'update',
        path: `streams/${id}`,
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
