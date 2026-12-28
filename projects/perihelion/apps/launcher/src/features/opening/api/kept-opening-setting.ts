import { absentWhenMissing, writeFileAtomic } from '@microeinhundert/effect-kit';
import { Context, Effect, FileSystem, Layer, Option, Path, Schema, Semaphore, SubscriptionRef } from 'effect';

import { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The file that keeps the setting.
 */
const SETTING_FILE = 'opening.json';

/**
 * What the file holds.
 */
const KeptSetting = Schema.fromJsonString(
  Schema.Struct({
    isPlayed: Schema.Boolean,
  }),
);

/**
 * Reads what the file holds.
 */
const decodeSetting = Schema.decodeEffect(KeptSetting);

/**
 * Writes what the file holds.
 */
const encodeSetting = Schema.encodeEffect(KeptSetting);

/**
 * The path of the file in the Launcher's folder.
 */
const settingFile = Effect.gen(function* () {
  const path = yield* Path.Path;
  const launcherFolder = yield* LauncherFolder;

  return path.join(launcherFolder, SETTING_FILE);
});

/**
 * Whether the Opening plays: as the person chose, and it does where nobody has. A file that cannot be read counts as
 * that too, and is logged.
 */
const readSetting = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* settingFile;
  const text = yield* absentWhenMissing(fileSystem.readFileString(file));

  if (Option.isNone(text)) {
    return true;
  }

  const { isPlayed } = yield* decodeSetting(text.value);

  return isPlayed;
}).pipe(
  Effect.catch(({ _tag }) => {
    return Effect.logWarning('opening_setting_unreadable').pipe(Effect.annotateLogs('reason', _tag), Effect.as(true));
  }),
);

/**
 * Keeps whether the Opening plays.
 */
const writeSetting = Effect.fnUntraced(function* (isPlayed: boolean) {
  const fileSystem = yield* FileSystem.FileSystem;
  const launcherFolder = yield* LauncherFolder;
  const file = yield* settingFile;

  const text = yield* encodeSetting({
    isPlayed,
  });

  yield* fileSystem.makeDirectory(launcherFolder, {
    recursive: true,
  });
  yield* writeFileAtomic(file, text);
});

/**
 * Opens the setting as it was kept. It carries out one choice after the other, each to its end, so that the file holds
 * what the Launcher shows.
 */
const openSetting = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | LauncherFolder | Path.Path>(), Context.pick(FileSystem.FileSystem, LauncherFolder, Path.Path));
  const kept = yield* readSetting;
  const setting = yield* SubscriptionRef.make(kept);
  const turns = yield* Semaphore.make(1);

  return OpeningSetting.of({
    changes: SubscriptionRef.changes(setting),
    choose: (isPlayed) => {
      return SubscriptionRef.set(setting, isPlayed).pipe(
        Effect.andThen(writeSetting(isPlayed)),
        Effect.mapError((cause) => {
          return OpeningNotKept.make({
            cause,
          });
        }),
        turns.withPermits(1),
        Effect.uninterruptible,
        Effect.provideContext(services),
      );
    },
  });
});

/**
 * The setting of the Opening, kept in the Launcher's folder.
 */
export const keptOpeningSettingLayer = Layer.effect(OpeningSetting, openSetting);
