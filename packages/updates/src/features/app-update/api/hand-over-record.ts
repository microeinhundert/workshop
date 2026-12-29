import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Array, DateTime, Duration, Effect, FileSystem, Function, Option, Path, pipe, Schema } from 'effect';

import { HandOverStage, recordName } from '#src/features/app-update/model/hand-over-stage.ts';
import { contentFolder } from '#src/features/install/api/installed-versions.ts';
import { clearFolder } from '#src/features/install/api/library-clearing.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What the record of a change says: which app is changed, by the whole path a person opens it
 * from, and to which Version. It is on people's machines and is read by the old app and the
 * new one, whichever is opened: a change to it may only add what an older app can pass over.
 */
export const HandOverRecord = Schema.Struct({
  bundle: Schema.String.check(
    Schema.isPattern(/^\/(?:[^\0]*\/)?[^/\0]+\.app$/u, {
      expected: 'the whole path of an app',
    }),
  ),
  version: VersionNumber,
});

/**
 * What the record of a change says.
 */
export type HandOverRecord = typeof HandOverRecord.Type;

/**
 * A change that has begun, as its record says.
 */
export interface BegunHandOver extends HandOverRecord {
  /**
   * How long ago it began.
   */
  readonly age: Duration.Duration;
  readonly stage: HandOverStage;
}

/**
 * Where the apps of a change lie, and its record.
 */
export interface HandOverPlaces {
  /**
   * Where the old app waits.
   */
  readonly aside: string;
  /**
   * Where a person opens the app.
   */
  readonly bundle: string;
  /**
   * The folder of the record.
   */
  readonly record: string;
  /**
   * Where the newer app was fetched to.
   */
  readonly staged: string;
}

/**
 * What the file of a record holds.
 */
const RecordText = Schema.fromJsonString(HandOverRecord);

/**
 * Reads what the file of a record holds.
 */
const decodeRecord = Schema.decodeOption(RecordText);

/**
 * Writes what the file of a record holds.
 */
const encodeRecord = Schema.encodeEffect(RecordText);

/**
 * The folder of the record, which is there under the name of its stage.
 */
const recordFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const libraryFolder = yield* LibraryFolder;

  return path.join(libraryFolder, 'hand-over');
});

/**
 * The folder the old app waits in.
 */
const asideFolder = Effect.gen(function* () {
  const path = yield* Path.Path;
  const libraryFolder = yield* LibraryFolder;

  return path.join(libraryFolder, 'aside');
});

/**
 * Where the apps of a change lie, for a product whose app has a name. The old
 * one waits under that name: a person who misses it finds it with a search.
 */
export const handOverPlaces = Effect.fnUntraced(function* (name: string, { bundle, version }: HandOverRecord) {
  const path = yield* Path.Path;
  const aside = yield* asideFolder;
  const content = yield* contentFolder(version);

  const places: HandOverPlaces = {
    aside: path.join(aside, name),
    bundle,
    record: yield* recordFolder,
    staged: path.join(content, name),
  };

  return places;
});

/**
 * The file of the record at a stage.
 */
const recordFile = Effect.fnUntraced(function* (stage: HandOverStage) {
  const path = yield* Path.Path;
  const folder = yield* recordFolder;

  return path.join(folder, recordName(stage));
});

/**
 * Removes the record of a change, whatever stage it is at.
 */
export const dropRecord = Effect.fn('dropRecord')(function* () {
  const folder = yield* recordFolder;

  yield* clearFolder(folder);
});

/**
 * Removes the old app from where it waits, once a newer one has confirmed.
 */
export const clearAside = Effect.fn('clearAside')(function* () {
  const folder = yield* asideFolder;

  yield* clearFolder(folder);
});

/**
 * How long ago a record was written. It keeps its time as it is renamed. One the disk gives no time for is a new one.
 */
const ageOf = Effect.fnUntraced(function* ({ mtime }: FileSystem.File.Info) {
  const now = yield* DateTime.now;

  return pipe(
    mtime,
    Option.flatMap(DateTime.make),
    Option.map((written) => {
      return DateTime.distance(written, now);
    }),
    Option.getOrElse(Function.constant(Duration.zero)),
  );
});

/**
 * What the file of a record holds and how long ago it was written, none where the record is at another stage.
 */
const readAt = Effect.fnUntraced(function* (stage: HandOverStage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* recordFile(stage);

  /**
   * Reads the file, which fails where there is none.
   */
  const reading = Effect.gen(function* () {
    const info = yield* fileSystem.stat(file);

    return {
      age: yield* ageOf(info),
      stage,
      text: yield* fileSystem.readFileString(file),
    };
  });

  return yield* absentWhenMissing(reading);
});

/**
 * The change that has begun, none where there is none. The stages are looked at in their order, so that a record which
 * is renamed meanwhile is found at the next, and the last one it is found at counts.
 *
 * A record that says nothing readable is removed with a line in the log. The apps
 * stay where they are: nothing is moved or removed on the word of such a record.
 */
export const findHandOver = Effect.fn('findHandOver')(function* () {
  const records = yield* Effect.forEach(HandOverStage.literals, readAt, {
    concurrency: 1,
  });

  const last = Array.last(Array.getSomes(records));

  const begun = Option.flatMap(last, ({ age, stage, text }) => {
    return Option.map(decodeRecord(text), (record): BegunHandOver => {
      return {
        ...record,
        age,
        stage,
      };
    });
  });

  if (Option.isSome(last) && Option.isNone(begun)) {
    yield* Effect.annotateLogs(Effect.logWarning('hand_over_record_not_read'), 'stage', last.value.stage);
    yield* dropRecord();
  }

  return begun;
});

/**
 * Renames the record from one stage to another, and says whether it was there to be renamed. Only one can: of an app
 * and a script that do so at once, the one it says so to has decided.
 */
export const claimRecord = Effect.fn('claimRecord')(function* (from: HandOverStage, to: HandOverStage) {
  const fileSystem = yield* FileSystem.FileSystem;
  const before = yield* recordFile(from);
  const after = yield* recordFile(to);
  const renamed = yield* absentWhenMissing(fileSystem.rename(before, after));

  return Option.isSome(renamed);
});

/**
 * Makes way for the old app where it is to wait, and writes the record of the
 * change that begins, in the place of what an earlier one has left of either.
 */
export const beginRecord = Effect.fn('beginRecord')(function* (record: HandOverRecord) {
  const fileSystem = yield* FileSystem.FileSystem;
  const aside = yield* asideFolder;
  const folder = yield* recordFolder;
  const file = yield* recordFile('awaited');

  const text = yield* Effect.mapError(encodeRecord(record), (cause) => {
    return LibraryUnusable.make({
      cause,
    });
  });

  yield* dropRecord();
  yield* clearAside();
  yield* Effect.forEach(
    [aside, folder],
    (made) => {
      return fileSystem.makeDirectory(made, {
        recursive: true,
      });
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
  yield* writeFileAtomic(file, text);
});
