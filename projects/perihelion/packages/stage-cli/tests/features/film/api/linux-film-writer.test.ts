import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { failing, printing, type ProcessAnswer, temporaryDirectory, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Option, Path, String, Tuple } from 'effect';

import { writeFilm } from '#src/features/film/api/film-writer.ts';
import { FilmUnwritten } from '#src/features/film/model/film-failures.ts';
import { LINUX } from '#src/shared/model/engine-platform.ts';
import { onPlatform } from '#tests/helpers/on-platform.ts';
import { withScriptedProcesses } from '#tests/helpers/scripted-processes.ts';
import { withWrittenFiles } from '#tests/helpers/written-files.ts';

/**
 * Writes a film of two frames on Linux where an older one stands, with an `ffmpeg` that writes half a film and then
 * answers as given: the run, the film's path, what stands there afterwards and the names beside it.
 */
const filmed = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'floor.mp4': 'the older film',
  });

  const file = path.join(folder, 'floor.mp4');

  const film = {
    bitRate: 12_000_000,
    file,
    folder: '/frames',
    frameRate: 30,
  };

  const { processes, result } = yield* withScriptedProcesses(
    withWrittenFiles(writeFilm(film, ['1.png', '2.png']).pipe(onPlatform(LINUX)), {
      filesOf: Function.constant([Tuple.make(folder, 'floor.mp4.part')]),
      text: 'the new film',
    }),
    Function.constant(answer),
  );

  return {
    beside: yield* fileSystem.readDirectory(folder),
    file,
    process: Option.getOrThrow(Array.head(processes)),
    result,
    text: yield* fileSystem.readFileString(file),
  };
});

layer(NodeServices.layer)('A film on Linux', (it) => {
  it.effect('is written by ffmpeg from every PNG of the folder, in it, and takes the place of the older one once it is whole', () => {
    return Effect.gen(function* () {
      const { beside, file, process, result, text } = yield* filmed(printing(''));

      assertSuccess(result, undefined);
      assert.match(process.line, /^ffmpeg .*-xerror .*-framerate 30 -pattern_type glob -i \*\.png .*-b:v 12000000 /u);
      assert.isTrue(String.endsWith(process.line, ` ${file}.part`));
      assert.deepStrictEqual(process.cwd, Option.some('/frames'));
      assert.strictEqual(text, 'the new film');
      assert.deepStrictEqual(beside, ['floor.mp4']);
    });
  });

  it.effect.each([
    {
      answer: failing('1.png: Invalid data found\n'),
      problem: '1.png: Invalid data found',
      title: 'refuses a frame',
    },
    {
      answer: UNSTARTABLE,
      problem: 'it needs ffmpeg with libx264',
      title: 'is not installed',
    },
  ])('fails with FilmUnwritten and leaves the older one as it was, with nothing beside it, where ffmpeg $title', ({ answer, problem }) => {
    return Effect.gen(function* () {
      const { beside, result, text } = yield* filmed(answer);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, FilmUnwritten);
      assert.include(failure.message, problem);
      assert.strictEqual(text, 'the older film');
      assert.deepStrictEqual(beside, ['floor.mp4']);
    });
  });
});
