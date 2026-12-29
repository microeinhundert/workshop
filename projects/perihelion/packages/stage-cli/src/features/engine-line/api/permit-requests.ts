import { DigitsNumberSchema, ownProcessId, randomToken, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Clock, Context, DateTime, Effect, FileSystem, Function, MutableHashSet, Option, Order, Path, pipe, Result, Schema, String } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { readText, removeFiles, unusable } from '#src/features/engine-line/api/permit-files.ts';
import { livesSince } from '#src/features/engine-line/api/process-life.ts';
import type { ProcessListUnanswered } from '#src/features/engine-line/model/engine-line-failures.ts';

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
 * Another request on the line that is not gone: who holds it, the name of its files and whether it has a permit raised.
 */
export interface OtherRequest {
  readonly hasPermit: boolean;
  readonly holder: string;
  readonly name: string;
}

/**
 * What a line's requests are read with.
 */
export interface RequestLine {
  readonly folder: string;
  /**
   * Whether work of a request still runs that has ended, by the name
   * of the request, as a program does that the request started.
   */
  readonly isWorkLeft: (name: string) => Effect.Effect<boolean, ProcessListUnanswered, ChildProcessSpawner.ChildProcessSpawner>;
  /**
   * The reasons warned of already, by which each is warned of once, though every look meets it again. They belong to
   * this value of the line: a run makes one for each turn it asks for, so a second turn warns anew.
   */
  readonly warnedReasons: MutableHashSet.MutableHashSet<string>;
}

/**
 * The names of the requests this very process has, by which it tells a record of its own that is live from one it left
 * behind, and from one of a killed process whose id it was given: its id alone is the same in all three. It is the
 * process's and not a line's, since a request must know those of the same process on another value of its line. No
 * request reads the name of another for its own: every name is drawn anew.
 */
const OwnRequests = Context.Reference<MutableHashSet.MutableHashSet<string>>('@microeinhundert/perihelion-stage-cli/features/engine-line/api/permit-requests/OwnRequests', {
  defaultValue: () => {
    return MutableHashSet.empty();
  },
});

/**
 * The record in each file of a request: who holds it and the process that waits or runs with it, by an id a request's
 * process can have. 0 and 1 are the system's own, and an id of 0 or less names a group of processes, so a record with
 * one of those is damaged, and its files are removed as those of a process that is gone.
 */
const RequestRecord = Schema.fromJsonString(
  Schema.Struct({
    holder: Schema.String,
    process: Schema.Int.check(Schema.isGreaterThan(1)),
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
 * Reads a request's arrival from those digits, in milliseconds since the epoch.
 */
const decodeArrival = Schema.decodeOption(DigitsNumberSchema);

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
 * A new place for a request of this process: its arrival now, then a token that sets it apart from every other request,
 * those of the same millisecond too, and the process it runs in.
 */
export const placeOf = Effect.fnUntraced(function* (holder: string) {
  const arrival = yield* Clock.currentTimeMillis;
  const token = yield* randomToken;
  const ownRequests = yield* OwnRequests;

  const place: Place = {
    holder,
    name: `${String.padStart(`${arrival}`, ARRIVAL_DIGITS, '0')}-${token}`,
    process: yield* ownProcessId,
  };

  MutableHashSet.add(ownRequests, place.name);

  return place;
});

/**
 * Writes the request's record into one of its files, whole or not at all, and to its end once begun: a write that went
 * on after its request was stopped would land after the request left the line, and stay.
 */
const writeRecord = Effect.fnUntraced(function* (folder: string, place: Place, file: string) {
  const path = yield* Path.Path;
  const text = yield* Effect.orDie(encodeRecord(place));

  yield* writeFileAtomic(path.join(folder, file), text).pipe(unusable(folder));
}, Effect.uninterruptible);

/**
 * Writes the request's ticket into the line's folder, which it makes first; written again
 * at every look, so that a line whose folder was removed meanwhile gets the ticket back.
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
 * What the process list did not answer: what was looked for, in words, and why it is not known.
 */
interface Unanswered {
  readonly reason: string;
  readonly sought: string;
}

/**
 * The holder of a request the process list did not answer for, as the requests behind it read it: it counts as running,
 * so every run behind it waits for as long as that lasts, and a person has to know what could not be looked for and
 * why. Each reason is also logged, once for a value of the line (`warnedReasons`).
 */
const unknownHolder = Effect.fnUntraced(function* ({ warnedReasons }: RequestLine, holder: string, { reason, sought }: Unanswered) {
  if (!MutableHashSet.has(warnedReasons, reason)) {
    MutableHashSet.add(warnedReasons, reason);

    yield* Effect.logWarning('process_list_unanswered').pipe(
      Effect.annotateLogs({
        holder,
        reason,
      }),
    );
  }

  return Option.some(`${holder} (${sought} could not be looked for: ${reason})`);
});

/**
 * The holder of a request that has ended, as the requests behind it read it,
 * where its work still runs or cannot be looked for; none where no work is left.
 */
const leftHolder = Effect.fnUntraced(function* (line: RequestLine, name: string, holder: string) {
  const isLeft = yield* Effect.result(line.isWorkLeft(name));

  if (Result.isFailure(isLeft)) {
    return yield* unknownHolder(line, holder, {
      reason: isLeft.failure.message,
      sought: 'its command line has ended, and its program',
    });
  }

  if (isLeft.success) {
    return Option.some(`${holder} (its command line has ended, but its program still runs)`);
  }

  return Option.none<string>();
});

/**
 * Ends the request: takes its permit and its ticket off the line, unless a program it started
 * may still run (`isProgramOut`) and does, or cannot be looked for. Such a request keeps its
 * place, as that of a killed process does, until a later request finds the program gone. So does
 * a file the system does not let it remove: a later request of this process removes it at once,
 * since the process knows the request no more, and one of another once this process is gone.
 */
export const leaveLine = Effect.fnUntraced(function* (line: RequestLine, place: Place, isProgramOut: boolean) {
  const ownRequests = yield* OwnRequests;

  MutableHashSet.remove(ownRequests, place.name);

  if (isProgramOut) {
    const left = yield* leftHolder(line, place.name, place.holder);

    if (Option.isSome(left)) {
      return;
    }
  }

  yield* removeFiles(line.folder, [permitOf(place.name), ticketOf(place.name)]);
});

/**
 * Whether the process of a request has it still: this process where it knows the request, and any other where it lives
 * since the arrival the name of the request's files begins with, which every name of a request's file has
 * ({@link requestNameOf}). Another process that lives counts though its request has ended and left its files, which
 * only that process knows: they stay until it has ended too.
 */
const isLive = Effect.fnUntraced(function* (name: string, process: number) {
  const own = yield* ownProcessId;
  const ownRequests = yield* OwnRequests;
  const arrival = pipe(name, String.slice(0, ARRIVAL_DIGITS), decodeArrival, Option.flatMap(DateTime.make), Option.map(DateTime.toUtc));

  if (process === own) {
    return MutableHashSet.has(ownRequests, name);
  }

  if (Option.isNone(arrival)) {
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
 * The holder of a request from the text of its record, as the requests behind it read it, where its process has the
 * request still or, the request ended, its work still runs; none where neither is so, or the text is no record. The
 * process is asked for first: one that has the request no more starts no more work, so work not found then never comes.
 * Where the process list does not answer for either, the request counts as running, and its holder says so.
 */
const liveHolder = Effect.fnUntraced(function* (line: RequestLine, name: string, text: string) {
  const record = decodeRecord(text);

  if (Option.isNone(record)) {
    return Option.none<string>();
  }

  const { holder, process } = record.value;
  const live = yield* Effect.result(isLive(name, process));

  if (Result.isFailure(live)) {
    return yield* unknownHolder(line, holder, {
      reason: live.failure.message,
      sought: 'its process',
    });
  }

  if (live.success) {
    return Option.some(holder);
  }

  return yield* leftHolder(line, name, holder);
});

/**
 * The request of a name among the files of the line's folder, none where it left meanwhile, it is gone
 * ({@link liveHolder}) or its files hold no record, as a process that was killed leaves them: such files are removed.
 * No other request ever has their name, so the removal can take none of a live one, however late it comes.
 */
const foundRequest = (line: RequestLine, files: readonly string[]) => {
  return Effect.fnUntraced(function* (name: string) {
    const own = Array.intersection([ticketOf(name), permitOf(name)], files);
    const text = yield* textIn(line.folder, own);

    if (Option.isNone(text)) {
      return Option.none<OtherRequest>();
    }

    const found = yield* liveHolder(line, name, text.value);

    if (Option.isNone(found)) {
      yield* removeFiles(line.folder, own);
    }

    return Option.map(found, (holder): OtherRequest => {
      return {
        hasPermit: Array.contains(own, permitOf(name)),
        holder,
        name,
      };
    });
  });
};

/**
 * The other requests on the line that are not gone, in order of
 * arrival, the files of the ones that are removed on the way.
 */
export const otherRequests = Effect.fnUntraced(function* (line: RequestLine, place: Place) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* fileSystem.readDirectory(line.folder).pipe(unusable(line.folder));
  const names = pipe(files, Array.filterMap(requestNameOf), Array.dedupe, Array.sort(Order.String));

  const found = yield* Effect.forEach(Array.difference(names, [place.name]), foundRequest(line, files), {
    concurrency: 1,
  });

  return Array.getSomes(found);
});
