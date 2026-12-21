import { ownProcessId, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Clock, Effect, FileSystem, Option, Order, Path, Schema, String } from 'effect';

import { isLive, type Place, randomTag, readText, removeFiles, unusable } from '#src/shared/api/permit-files.ts';

/**
 * A live ticket of the line: who holds it and the name of its file.
 */
interface LiveTicket {
  readonly holder: string;
  readonly name: string;
}

/**
 * A ticket's record: who holds it and the process that waits or runs with it.
 */
const TicketRecord = Schema.fromJsonString(
  Schema.Struct({
    holder: Schema.String,
    process: Schema.Int,
  }),
);

/**
 * Reads a ticket's record, none where it is not one.
 */
const decodeTicket = Schema.decodeOption(TicketRecord);

/**
 * Writes a ticket's record.
 */
const encodeTicket = Schema.encodeEffect(TicketRecord);

/**
 * The ending of a ticket's file.
 */
const TICKET_ENDING = '.ticket';

/**
 * The digits a ticket's arrival is written with, so that the files sort in order of arrival as text.
 */
const ARRIVAL_DIGITS = 15;

/**
 * A new place for a request: its arrival now, then a random tag that orders the tickets of the same millisecond, and
 * the process it runs in.
 */
export const placeOf = Effect.fnUntraced(function* (holder: string) {
  const arrival = yield* Clock.currentTimeMillis;
  const tag = yield* randomTag;

  return {
    holder,
    name: `${String.padStart(`${arrival}`, ARRIVAL_DIGITS, '0')}-${tag}${TICKET_ENDING}`,
    process: yield* ownProcessId,
  };
});

/**
 * Writes the request's ticket, whole or not at all; written again at every check, so that a line whose folder was
 * removed meanwhile gets the ticket back.
 */
export const writeTicket = Effect.fnUntraced(function* (folder: string, place: Place) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeTicket(place));

  yield* fileSystem
    .makeDirectory(folder, {
      recursive: true,
    })
    .pipe(unusable(folder));
  yield* writeFileAtomic(path.join(folder, place.name), text).pipe(unusable(folder));
});

/**
 * The ticket of a file of the line, none where it is gone, is no ticket or its process is gone, as a process that was
 * killed leaves it: such a ticket is removed.
 */
const liveTicket = (folder: string) => {
  return Effect.fnUntraced(function* (name: string) {
    const text = yield* readText(folder, name);
    const ticket = Option.flatMap(text, decodeTicket);

    if (Option.isNone(ticket) || !(yield* isLive(ticket.value.process))) {
      yield* removeFiles(folder, [name]);

      return Option.none<LiveTicket>();
    }

    return Option.some({
      holder: ticket.value.holder,
      name,
    });
  });
};

/**
 * The live tickets of the line in order of arrival, the ones of gone processes removed on the way.
 */
export const liveTickets = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(folder).pipe(unusable(folder));
  const tickets = Array.sort(Array.filter(names, String.endsWith(TICKET_ENDING)), Order.String);

  const live = yield* Effect.forEach(tickets, liveTicket(folder), {
    concurrency: 1,
  });

  return Array.getSomes(live);
});
