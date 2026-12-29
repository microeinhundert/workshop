import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { failing, forkUntilSleeping, HANGING, signalled, temporaryDirectory, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Option, Path } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { SequenceTooShort } from '#src/features/captures/model/capture-failures.ts';
import { FilmUnwritten } from '#src/features/film/model/film-failures.ts';
import { flagRefused, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * How long a film may take before its writer is stopped.
 */
const FILM_DEADLINE = Duration.minutes(10);

/**
 * A folder `<name>.frames` with as many frames as asked, named
 * as the engine names them, beside a note that is no frame.
 */
const framesFolder = Effect.fnUntraced(function* (count: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = yield* temporaryDirectory({});
  const folder = path.join(parent, 'floor.frames');

  const frames = Array.makeBy(count, (index) => {
    return `MovieFrame0000${index}.png`;
  });

  yield* fileSystem.makeDirectory(folder);

  yield* Effect.forEach(
    [...frames, 'notes.txt'],
    (file) => {
      return fileSystem.writeFileString(path.join(folder, file), '');
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );

  return {
    film: path.join(parent, 'floor.mp4'),
    folder,
  };
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Film command', (it) => {
  it.effect('film writes the frames of a folder, in the order of their names, into a film beside it and prints its path, frames and length', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { film, folder } = yield* framesFolder(3);
      const { lines, processes, result } = yield* runStage(['film', folder]);
      const writer = path.join(import.meta.dirname, '../../../tooling/film/WriteFilm.swift');
      const printed = yield* TestConsole.logLines;

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, [`xcrun swift ${writer} ${film} 30 12000000 MovieFrame00000.png MovieFrame00001.png MovieFrame00002.png`]);
      assert.deepStrictEqual(
        Array.map(processes, ({ cwd }) => {
          return cwd;
        }),
        [Option.some(folder)],
      );
      assert.deepStrictEqual(printed, [`filmed ${film}: 3 frames, 0.1 s`]);
    });
  });

  it.effect('film takes the rate, the bits and the file it is given', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { film, folder } = yield* framesFolder(2);
      const output = path.join(path.dirname(film), 'other.mp4');
      const { lines, result } = yield* runStage(['film', folder, '--frame-rate', '60', '--megabits', '6', '--output', output]);

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), `WriteFilm.swift ${output} 60 6000000 MovieFrame00000.png`);
    });
  });

  it.effect('film refuses an output that is no .mp4', () => {
    return Effect.gen(function* () {
      const { folder } = yield* framesFolder(2);
      const { lines, result } = yield* runStage(['film', folder, '--output', 'film.mov']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        flagRefused(['stage', 'film'], {
          expected: 'Expected a file that ends in .mp4',
          option: 'output',
          value: 'film.mov',
        }),
      );
    });
  });

  it.effect('film fails with SequenceTooShort where the folder holds fewer than two frames', () => {
    return Effect.gen(function* () {
      const { folder } = yield* framesFolder(1);
      const { lines, result } = yield* runStage(['film', folder]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.deepStrictEqual(lines, []);
      deepStrictEqual(
        failure,
        SequenceTooShort.make({
          message: `${folder} holds 1 frame (.png), and a sequence takes two: write one with \`npm run unreal:capture -- --sequence <frames>\`.`,
        }),
      );
    });
  });

  it.effect('film fails with FilmUnwritten, giving the reason the writer printed, where a frame cannot be read', () => {
    return Effect.gen(function* () {
      const { film, folder } = yield* framesFolder(2);

      const { result } = yield* runStage(['film', folder], undefined, () => {
        return failing('MovieFrame00001.png could not be read as an image\n');
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        FilmUnwritten.make({
          message: `${film} was not written: MovieFrame00001.png could not be read as an image`,
        }),
      );
    });
  });

  it.effect('film fails with FilmUnwritten, naming what it needs, where Swift cannot be started', () => {
    return Effect.gen(function* () {
      const { folder } = yield* framesFolder(2);

      const { result } = yield* runStage(['film', folder], undefined, () => {
        return UNSTARTABLE;
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, FilmUnwritten);
      assert.include(failure.message, 'Could not run its writer');
      assert.include(failure.message, 'it needs a Mac with Xcode');
    });
  });

  it.effect('film fails with FilmUnwritten, giving what the writer printed, where a signal ends it', () => {
    return Effect.gen(function* () {
      const { film, folder } = yield* framesFolder(2);

      const { result } = yield* runStage(['film', folder], undefined, () => {
        return {
          ...signalled('SIGTRAP'),
          stderr: 'Fatal error: Index out of range\n',
        };
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        FilmUnwritten.make({
          message: `${film} was not written: its writer was stopped by SIGTRAP before it finished; Fatal error: Index out of range`,
        }),
      );
    });
  });

  it.effect('film stops a writer that has not finished after ten minutes', () => {
    return Effect.gen(function* () {
      const { folder } = yield* framesFolder(2);

      const run = yield* forkUntilSleeping(
        runStage(['film', folder], undefined, () => {
          return HANGING;
        }),
        FILM_DEADLINE,
      );

      yield* TestClock.adjust(FILM_DEADLINE);

      const { result } = yield* Fiber.join(run);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, FilmUnwritten);
      assert.include(failure.message, 'had not finished after 10m');
    });
  });
});
