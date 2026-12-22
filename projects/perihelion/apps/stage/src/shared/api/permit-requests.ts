import { ownProcessId, randomToken, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Clock, DateTime, Effect, FileSystem, Function, Number, Option, Order, Path, pipe, Result, Schema, String } from 'effect';

import { readText, removeFiles, unusable } from '#src/shared/api/permit-files.ts';
import { livesSince } from '#src/shared/api/process-life.ts';

/**
 * A request's place on a permit line: the name its files have before their endings, which no other request's have and
 * which sorts it among the others in order of arrival, who holds it, and the process that waits or runs with it.
 */
export interface Place {
  readonly holder: string;
  readonly name: string;
  readonly process: number;
}

/**
 * Another request on the line whose process lives: who holds it, the name of its files and whether it has a permit
 * raised.
 */
export interface OtherRequest {
  readonly hasPermit: boolean;
  readonly holder: string;
  readonly name: string;
}

/**
 * The record in each file of a request: who holds it and the process that waits or runs with it.
 */
const RequestRecord = Schema.fromJsonString(
  Schema.Struct({
    holder: Schema.String,
    process: Schema.Int,
  }),
);

/**
 * Reads a request's record, none where it is not one.
 */
const decodeRecord = Schema.decodeOption(RequestRecord);

/**
 * Writes a request's record.
 */
const encodeRecord = Schema.encodeEffect(RequestRecord);

/**
 * The file a request has on the line from its arrival to its end, by the name of its files.
 */
const ticketOf = String.concat('.ticket');

/**
 * The file a request has beside its ticket while its permit is raised, by the name of its files.
 */
const permitOf = String.concat('.permit');

/**
 * The digits a request's arrival is written with, so that its files sort in order of arrival as text.
 */
const ARRIVAL_DIGITS = 15;

/**
 * A file of a request: its arrival and its token, then one of the two endings.
 */
const REQUEST_FILE = /^(\d{15}-\w+)\.(?:permit|ticket)$/u;

/**
 * The name of the request a file of the folder belongs to, none for a file of no request.
 */
const requestNameOf = (file: string) => {
  return pipe(
    String.match(file, REQUEST_FILE),
    Option.flatMap(([, name]) => {
      return Option.fromUndefinedOr(name);
    }),
    Result.fromOption(Function.constVoid),
  );
};

/**
 * A new place for a request: its arrival now, then a token that sets it apart from every other request, those of the
 * same millisecond too, and the process it runs in.
 */
export const placeOf = Effect.fnUntraced(function* (holder: string) {
  const arrival = yield* Clock.currentTimeMillis;
  const token = yield* randomToken;

  const place: Place = {
    holder,
    name: `${String.padStart(`${arrival}`, ARRIVAL_DIGITS, '0')}-${token}`,
    process: yield* ownProcessId,
  };

  return place;
});

/**
 * Writes the request's record into one of its files, whole or not at all.
 */
const writeRecord = Effect.fnUntraced(function* (folder: string, place: Place, file: string) {
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeRecord(place));

  yield* writeFileAtomic(path.join(folder, file), text).pipe(unusable(folder));
});

/**
 * Writes the request's ticket into the line's folder, which it makes first; written again at every look, so that a line
 * whose folder was removed meanwhile gets the ticket back.
 */
export const writeTicket = Effect.fnUntraced(function* (folder: string, place: Place) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem
    .makeDirectory(folder, {
      recursive: true,
    })
    .pipe(unusable(folder));
  yield* writeRecord(folder, place, ticketOf(place.name));
});

/**
 * Raises the request's permit, for every other request to see.
 */
export const raisePermit = (folder: string, place: Place) => {
  return writeRecord(folder, place, permitOf(place.name));
};

/**
 * Takes back the request's permit, its ticket staying where it is.
 */
export const withdrawPermit = (folder: string, place: Place) => {
  return removeFiles(folder, [permitOf(place.name)]);
};

/**
 * Takes the request off the line, its permit and its ticket. A file it cannot remove is left for a later request,
 * which removes it once the process is gone.
 */
export const leaveLine = (folder: string, place: Place) => {
  return removeFiles(folder, [permitOf(place.name), ticketOf(place.name)]);
};

/**
 * Whether the process of a request lives still: this process does, and any other where it lives since the arrival the
 * name of the request's files begins with, which every name of a request's file has ({@link requestNameOf}).
 */
const isLive = Effect.fnUntraced(function* (name: string, process: number) {
  const own = yield* ownProcessId;
  const arrival = pipe(name, String.slice(0, ARRIVAL_DIGITS), Number.parse, Option.flatMap(DateTime.make), Option.map(DateTime.toUtc));

  if (process === own || Option.isNone(arrival)) {
    return true;
  }

  return yield* livesSince(process, arrival.value);
});

/**
 * The record in the first of a request's files that is still there, none where none is: the request left meanwhile.
 */
const textIn = Effect.fnUntraced(function* (folder: string, files: readonly string[]) {
  const texts = yield* Effect.forEach(
    files,
    (file) => {
      return readText(folder, file);
    },
    {
      concurrency: 1,
    },
  );

  return Array.head(Array.getSomes(texts));
});

/**
 * The record of a request from its text where its process lives; none where it does not, or the text is no record.
 */
const liveRecord = Effect.fnUntraced(function* (name: string, text: string) {
  const record = decodeRecord(text);

  if (Option.isNone(record) || !(yield* isLive(name, record.value.process))) {
    return Option.none<typeof RequestRecord.Type>();
  }

  return record;
});

/**
 * The files of the line's folder at a look.
 */
interface Listing {
  readonly files: readonly string[];
  readonly folder: string;
}

/**
 * The request of a name among the files of the folder, none where it left meanwhile, its process is gone or its files
 * hold no record, as a process that was killed leaves them: such files are removed. No other request ever has their
 * name, so the removal can take none of a live one, however late it comes.
 */
const foundRequest = ({ files, folder }: Listing) => {
  return Effect.fnUntraced(function* (name: string) {
    const own = Array.intersection([ticketOf(name), permitOf(name)], files);
    const text = yield* textIn(folder, own);

    if (Option.isNone(text)) {
      return Option.none<OtherRequest>();
    }

    const record = yield* liveRecord(name, text.value);

    if (Option.isNone(record)) {
      yield* removeFiles(folder, own);
    }

    return Option.map(record, ({ holder }): OtherRequest => {
      return {
        hasPermit: Array.contains(own, permitOf(name)),
        holder,
        name,
      };
    });
  });
};

/**
 * The other requests on the line whose processes live, in order of arrival, the files of the ones that are gone removed
 * on the way.
 */
export const otherRequests = Effect.fnUntraced(function* (folder: string, place: Place) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* fileSystem.readDirectory(folder).pipe(unusable(folder));
  const names = pipe(files, Array.filterMap(requestNameOf), Array.dedupe, Array.sort(Order.String));

  const listing: Listing = {
    files,
    folder,
  };

  const found = yield* Effect.forEach(Array.difference(names, [place.name]), foundRequest(listing), {
    concurrency: 1,
  });

  return Array.getSomes(found);
});
