import { writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, Result, Schema } from 'effect';

import { isLive, type Place, randomTag, readText, removeFiles, unusable } from '#src/shared/api/permit-files.ts';

/**
 * A permit a live process holds: who holds it and the name of the ticket it was taken with.
 */
interface HeldPermit {
  readonly holder: string;
  readonly ticket: string;
}

/**
 * A slot of the line as a check finds it: the name of its file and the permit a live process holds there, none where
 * it is free.
 */
interface FoundSlot {
  readonly permit: Option.Option<HeldPermit>;
  readonly slot: string;
}

/**
 * A permit's record: who holds it, the process that runs with it and the name of the ticket it was taken with.
 */
const PermitRecord = Schema.fromJsonString(
  Schema.Struct({
    holder: Schema.String,
    process: Schema.Int,
    ticket: Schema.String,
  }),
);

/**
 * Reads a permit's record, none where it is not one.
 */
const decodePermit = Schema.decodeOption(PermitRecord);

/**
 * Writes a permit's record.
 */
const encodePermit = Schema.encodeEffect(PermitRecord);

/**
 * The names of the files of the line's permits, one per permit: a permit is held while its file is there.
 */
const slotsOf = (permits: number) => {
  return Array.makeBy(permits, (index) => {
    return `permit-${index}`;
  });
};

/**
 * Frees a permit whose process is gone. It moves the permit aside first, which only one request can, and reads what it
 * moved: a permit taken anew since it was judged, which it moved by mistake, goes back where it was, unless a third
 * request took the slot in that moment.
 */
const freePermit = Effect.fnUntraced(function* (folder: string, slot: string, judged: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const aside = `${slot}.gone-${yield* randomTag}`;

  yield* fileSystem.rename(path.join(folder, slot), path.join(folder, aside)).pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.void)), unusable(folder));

  const moved = yield* readText(folder, aside);

  const mistaken = Option.exists(moved, (text) => {
    return text !== judged;
  });

  if (mistaken) {
    yield* fileSystem.link(path.join(folder, aside), path.join(folder, slot)).pipe(Effect.catchReason('PlatformError', 'AlreadyExists', Function.constant(Effect.void)), unusable(folder));
  }

  yield* removeFiles(folder, [aside]);
});

/**
 * A slot of the line, with the permit a live process holds there; a permit whose process is gone, or that is no
 * permit, is freed.
 */
const foundSlot = (folder: string) => {
  return Effect.fnUntraced(function* (slot: string) {
    const text = yield* readText(folder, slot);
    const permit = Option.flatMap(text, decodePermit);
    const live = Option.isSome(permit) && (yield* isLive(permit.value.process));

    if (Option.isSome(text) && !live) {
      yield* freePermit(folder, slot, text.value);
    }

    const found: FoundSlot = {
      permit: Option.filter(permit, Function.constant(live)),
      slot,
    };

    return found;
  });
};

/**
 * The slot of a permit found free, failing for a held one.
 */
const requireFree = ({ permit, slot }: FoundSlot) => {
  if (Option.isSome(permit)) {
    return Result.failVoid;
  }

  return Result.succeed(slot);
};

/**
 * The permits of the line in order of their slots: the ones live processes hold, and the free slots.
 */
export const linePermits = Effect.fnUntraced(function* (folder: string, permits: number) {
  const found = yield* Effect.forEach(slotsOf(permits), foundSlot(folder), {
    concurrency: 1,
  });

  return {
    free: Array.filterMap(found, requireFree),
    held: Array.getSomes(
      Array.map(found, ({ permit }) => {
        return permit;
      }),
    ),
  };
});

/**
 * Takes the permit of a free slot for the request, whole or not at all: the permit is written into a file of its own
 * and linked to the slot's name, which fails where another request took the slot first. Answers whether it took it.
 */
export const takePermit = Effect.fnUntraced(function* (folder: string, slot: string, place: Place) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const claim = `${place.name}.claim`;

  const text = yield* Effect.orDie(
    encodePermit({
      holder: place.holder,
      process: place.process,
      ticket: place.name,
    }),
  );

  yield* writeFileAtomic(path.join(folder, claim), text).pipe(unusable(folder));

  return yield* fileSystem.link(path.join(folder, claim), path.join(folder, slot)).pipe(
    Effect.as(true),
    Effect.catchReason('PlatformError', 'AlreadyExists', () => {
      return Effect.succeed(false);
    }),
    unusable(folder),
    Effect.ensuring(Effect.ignore(removeFiles(folder, [claim]))),
  );
});

/**
 * Whether the permit of a slot was taken with the request's ticket.
 */
const takenWith = (folder: string, place: Place) => {
  return (slot: string) => {
    return Effect.map(readText(folder, slot), (text) => {
      return Option.exists(Option.flatMap(text, decodePermit), ({ ticket }) => {
        return ticket === place.name;
      });
    });
  };
};

/**
 * Gives up the request's place on the line: the permit it took, its ticket and the claim it may have been writing when
 * it was stopped. A file it cannot remove is left for a later request, which removes it once the process is gone.
 */
export const leaveLine = Effect.fnUntraced(function* (folder: string, permits: number, place: Place) {
  const own = yield* Effect.filter(slotsOf(permits), takenWith(folder, place), {
    concurrency: 1,
  });

  yield* removeFiles(folder, [...own, place.name, `${place.name}.claim`]);
});
