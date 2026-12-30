import { Array, Effect, Function, HashMap, Option, Path, pipe, Ref, Struct } from 'effect';

import { verifyCaptureFiles } from '#src/features/captures/api/capture-files.ts';
import { completeRecord } from '#src/features/captures/api/capture-record.ts';
import { recordFile } from '#src/features/captures/model/capture-file-names.ts';
import { runAccompanied, type RunEnd } from '#src/features/engine-runs/api/engine-process.ts';
import { cleanGame } from '#src/features/engine-runs/api/game-run.ts';
import type { RunFiles } from '#src/features/engine-runs/api/run-files.ts';
import { sittingRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { preparePicture, untilWritten } from '#src/features/sitting/lib/prepare-picture.ts';
import { type ReadyPictures, requireInTime, requireReady } from '#src/features/sitting/model/ready-pictures.ts';
import { FIRST_PICTURE, type Sitting, sittingCommands, sittingFiles, type SittingPicture } from '#src/features/sitting/model/sitting.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';
import type { UnrealEngine } from '#src/shared/model/unreal-engine.ts';

/**
 * What goes on beside the engine: makes the stage ready for
 * each picture in its turn, once the one before it is written.
 */
const preparing = ({ pictures }: Sitting, captures: string, ready: Ref.Ref<ReadyPictures>) => {
  const before = Array.prepend(Array.map(pictures, Struct.get('name')), FIRST_PICTURE);

  /**
   * Makes the stage ready for a picture of a run that writes the log, once the picture before it is written.
   */
  const inTurn = (log: string) => {
    return Effect.fnUntraced(function* ([last, picture]: readonly [string, SittingPicture], position: number) {
      const path = yield* Path.Path;

      yield* untilWritten(path.join(captures, recordFile(last)));

      const turn = {
        index: position + 1,
        log,
      };

      const isReady = yield* preparePicture(turn, picture);

      yield* Ref.update(ready, HashMap.set(picture.name, isReady));
    });
  };

  return ({ log }: RunFiles) => {
    return Effect.forEach(Array.zip(before, pictures), inTurn(log), {
      concurrency: 1,
      discard: true,
    });
  };
};

/**
 * Where and when a picture was taken, as its record says it: at the second the Show stood at, where it played into it.
 */
const takenAsStood = ({ name, taken }: SittingPicture, ready: ReadyPictures) => {
  return pipe(
    HashMap.get(ready, name),
    Option.flatMap(Struct.get('stoodAt')),
    Option.match({
      onNone: Function.constant(taken),
      onSome: (seconds) => {
        return Struct.assign(taken, {
          seconds,
        });
      },
    }),
  );
};

/**
 * The proof of a sitting: that its run is clean and wrote every picture, whose record
 * then says what the stage was sent before it, and where and when it was taken.
 */
const provenSitting = (sitting: Sitting, captures: string, ready: Ref.Ref<ReadyPictures>) => {
  return Effect.fnUntraced(function* (end: RunEnd) {
    const path = yield* Path.Path;
    const logged = yield* cleanGame(end);
    const readyPictures = yield* Ref.get(ready);

    yield* verifyCaptureFiles(captures, sittingFiles(sitting));
    yield* Effect.fromResult(requireReady(sitting, readyPictures));
    yield* Effect.fromResult(requireInTime(sitting, readyPictures, logged));
    yield* Effect.forEach(
      sitting.pictures,
      (picture) => {
        const circumstances = {
          requests: picture.requests,
          settings: sitting.placement.settings,
          taken: takenAsStood(picture, readyPictures),
        };

        return completeRecord(path.join(captures, recordFile(picture.name)), circumstances, logged);
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });
};

/**
 * Takes the pictures of a sitting into the captures folder in one run of the game, each of a stage that was sent its
 * scene and its requests. Stops the run and fails where the stage refuses one or a picture was begun too early.
 */
export const takePictures = Effect.fn('takePictures')(function* (engine: UnrealEngine, stage: ProjectLayout, sitting: Sitting) {
  const ready = yield* Ref.make<ReadyPictures>(HashMap.empty());

  const run = sittingRun(engine, stage, {
    commands: sittingCommands(sitting),
    files: sittingFiles(sitting),
    placement: sitting.placement,
    resolution: sitting.resolution,
  });

  yield* runAccompanied(run, preparing(sitting, stage.captures, ready), provenSitting(sitting, stage.captures, ready));
});
