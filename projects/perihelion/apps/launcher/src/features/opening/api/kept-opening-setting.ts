import { Context, Effect, FileSystem, Function, Layer, Option, Path, Schema, Semaphore, Struct, SubscriptionRef } from 'effect';

import { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';
import { OpeningSetting } from '#src/features/opening/model/opening-setting.ts';
import { keptFile } from '#src/shared/api/kept-file.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The setting as it is kept.
 */
const keptSetting = keptFile(
  'opening.json',
  Schema.Struct({
    isPlayed: Schema.Boolean,
  }),
);

/**
 * Whether the Opening plays: as the person chose, and it does where nobody has.
 */
const readSetting = Effect.map(
  keptSetting.read,
  Option.match({
    onNone: Function.constTrue,
    onSome: Struct.get('isPlayed'),
  }),
);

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
        Effect.andThen(
          keptSetting.write({
            isPlayed,
          }),
        ),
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
