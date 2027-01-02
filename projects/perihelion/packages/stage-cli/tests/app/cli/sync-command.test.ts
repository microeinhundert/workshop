import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { hashOf } from '@microeinhundert/perihelion-stage-files';
import { failing, printedText, temporaryDirectory, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Number, Option, pipe, Schema, Stream, String, Struct, Tuple } from 'effect';
import { TestConsole } from 'effect/testing';

import { PictureReport } from '#src/features/sync/model/picture-report.ts';
import { LINUX, MAC } from '#src/shared/model/engine-platform.ts';
import { onPlatform } from '#tests/helpers/on-platform.ts';
import { pictureLog } from '#tests/helpers/picture-logs.ts';
import { failingTool, passingTools } from '#tests/helpers/scripted-processes.ts';
import { type EngineWrites, runStage } from '#tests/helpers/stage-runs.ts';
import { argumentsOf, withWrittenFiles } from '#tests/helpers/written-files.ts';

/**
 * Reads what `sync pictures` printed.
 */
const decodeReport = Schema.decodeEffect(Schema.fromJsonString(PictureReport));

/**
 * How many bytes come before the samples of a sound.
 */
const HEAD_BYTES = 44;

/**
 * A Mac on which a program writes the file of a name that it was asked for.
 */
const writingOnMac = (name: string): EngineWrites => {
  return (effect) => {
    return withWrittenFiles(effect.pipe(onPlatform(MAC)), {
      filesOf: (command) => {
        return pipe(
          argumentsOf(command),
          Array.findFirst(String.endsWith(`/${name}`)),
          Option.map((file) => {
            return Tuple.make(pipe(file, String.slice(0, -(name.length + 1))), name);
          }),
          Option.toArray,
        );
      },
      text: 'the new one',
    });
  };
};

/**
 * A Mac on which `ffmpeg` writes the recording it was asked to fill in.
 */
const recordingOnMac = writingOnMac('filled.mov');

/**
 * A Mac on which the recorder writes the recording as the system gives it.
 */
const recordingChanges = writingOnMac('changes.mov');

/**
 * Every program passes but the one that fills in the frames of a recording.
 */
const failingToFill = (line: string) => {
  if (String.endsWith(line, '/filled.mov')) {
    return failing('No space left on device\n');
  }

  return passingTools();
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Sync command', (it) => {
  it.effect('sync track writes six minutes that click on every beat at 128 BPM, the same file each time', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory();
      const { lines, result } = yield* runStage(['sync', 'track', `${folder}/shows`]);
      const text = yield* Effect.map(TestConsole.logLines, printedText);
      const file = `${folder}/shows/tracks/clicks/sound.wav`;
      const sound = yield* fileSystem.readFile(file);
      const samples = new Int16Array(Uint8Array.from(sound.subarray(HEAD_BYTES)).buffer);

      /**
       * The loudest of the samples from a second of the sound on, for a fiftieth of a second.
       */
      const loudestFrom = (seconds: number) => {
        const from = Math.round(seconds * 48_000);

        return Number.ReducerMax.combineAll(samples.slice(from, from + 960).map(Math.abs));
      };

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.strictEqual(text, `wrote ${file}`);
      assert.strictEqual(samples.length, 360 * 48_000);
      assert.deepStrictEqual(
        Array.map([0, 1, 96, 767], (beat) => {
          return [loudestFrom(beat * 0.46875) > 16_000, loudestFrom(beat * 0.46875 + 0.021)];
        }),
        Array.replicate([true, 0], 4),
      );

      const track = yield* hashOf(Stream.make(sound));
      assert.strictEqual(track, '2120e67b6556189421165e201cddc603da657e32b2da76466efa972a9600a225');
    });
  });

  it.effect.each([
    {
      answer: failing('Invalid data found when processing input\n'),
      problem: 'Invalid data found when processing input',
      title: 'finds no recording in the file',
    },
    {
      answer: UNSTARTABLE,
      problem: 'it takes ffmpeg, from the package of that name',
      title: 'is not installed',
    },
  ])('sync measure fails with RecordingUnreadable, which names the file and the reason, where ffmpeg $title', ({ answer, problem }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'notes.mov': 'not a recording',
      });

      const { result } = yield* runStage(['sync', 'measure', `${folder}/notes.mov`], Function.identity, Function.constant(answer));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'RecordingUnreadable');
      assert.include(failure.message, `${folder}/notes.mov was not read: `);
      assert.include(failure.message, problem);
    });
  });

  it.effect('sync record has the system record the stage for the click track and the time to start it, fills in the frames where nothing changed, and puts it in the place of an older one', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        'mac.mov': 'an older one',
      });

      const { lines, result } = yield* runStage(['sync', 'record', `${folder}/mac.mov`], recordingOnMac);
      const printed = yield* TestConsole.logLines;
      const text = yield* fileSystem.readFileString(`${folder}/mac.mov`);
      const beside = yield* fileSystem.readDirectory(folder);

      assertSuccess(result, undefined);
      assert.lengthOf(lines, 3);
      assert.match(lines[0] ?? '', /^ffmpeg .* -c:v libx264 -f null -$/u);
      assert.match(lines[1] ?? '', /^xcrun swift .*\/tooling\/sync\/RecordStage\.swift .*\/changes\.mov 400$/u);
      assert.match(lines[2] ?? '', /^ffmpeg .* -i .*\/changes\.mov -vf fps=60:round=up .*\/filled\.mov$/u);
      assert.deepStrictEqual(printed, [`recorded ${folder}/mac.mov`]);
      assert.strictEqual(text, 'the new one');
      assert.deepStrictEqual(beside, ['mac.mov']);
    });
  });

  it.effect.each([
    {
      answer: failingTool('xcrun', ''),
      platform: MAC,
      problem: 'for the reason above',
      started: 2,
      title: 'the recorder refuses',
    },
    {
      answer: Function.constant(UNSTARTABLE),
      platform: MAC,
      problem: 'Could not run ffmpeg',
      started: 1,
      title: 'ffmpeg is not installed, before anything is recorded',
    },
    {
      answer: passingTools,
      platform: LINUX,
      problem: 'only on a Mac',
      started: 0,
      title: 'it is no Mac',
    },
  ])('sync record fails with StageUnrecorded and leaves an older recording as it was where $title', ({ answer, platform, problem, started }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        'mac.mov': 'an older one',
      });

      const { lines, result } = yield* runStage(['sync', 'record', `${folder}/mac.mov`], onPlatform(platform), answer);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const text = yield* fileSystem.readFileString(`${folder}/mac.mov`);
      const beside = yield* fileSystem.readDirectory(folder);

      assert.strictEqual(failure._tag, 'StageUnrecorded');
      assert.include(failure.message, problem);
      assert.lengthOf(lines, started);
      assert.strictEqual(text, 'an older one');
      assert.deepStrictEqual(beside, ['mac.mov']);
    });
  });

  it.effect('sync record keeps what it recorded beside the recording, and names it, where the frames cannot be filled in', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const folder = yield* temporaryDirectory({
        'mac.mov': 'an older one',
      });

      const { result } = yield* runStage(['sync', 'record', `${folder}/mac.mov`], recordingChanges, failingToFill);

      const failure = yield* Effect.flip(Effect.fromResult(result));
      const text = yield* fileSystem.readFileString(`${folder}/mac.mov`);
      const kept = yield* fileSystem.readFileString(`${folder}/mac.changes.mov`);
      const beside = yield* fileSystem.readDirectory(folder);

      assert.strictEqual(failure._tag, 'StageUnrecorded');
      assert.include(failure.message, 'No space left on device');
      assert.include(failure.message, `${folder}/mac.changes.mov`);
      assert.strictEqual(text, 'an older one');
      assert.strictEqual(kept, 'the new one');
      assert.sameMembers(beside, ['mac.mov', 'mac.changes.mov']);
    });
  });

  it.effect("sync pictures prints the hits in a stage's log, and refuses a log without any", () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'empty.log': 'nothing\n',
        'stage.log': pictureLog({
          ahead: 0.3,
          count: 20,
          from: 44.02,
          startsAt: 1000,
          takes: Function.constant(0.3),
        }),
      });

      const { result } = yield* runStage(['sync', 'pictures', `${folder}/stage.log`]);
      const { hits } = yield* Effect.flatMap(Effect.map(TestConsole.logLines, printedText), decodeReport);
      const refused = yield* runStage(['sync', 'pictures', `${folder}/empty.log`]);
      const failure = yield* Effect.flip(Effect.fromResult(refused.result));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(Array.map(hits, Struct.pick(['beat', 'offset'])), [
        {
          beat: 96,
          offset: 20,
        },
        {
          beat: 97,
          offset: 51.2,
        },
      ]);
      assert.strictEqual(failure._tag, 'HitsUnlogged');
    });
  });

  it.effect('sync record fails before it records where the folder of the recording is not there', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const { lines, result } = yield* runStage(['sync', 'record', `${folder}/none/mac.mov`], onPlatform(MAC));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'StageUnrecorded');
      assert.lengthOf(lines, 1);
    });
  });
});
