import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path, Record, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { GpuReport } from '#src/features/profile/model/gpu-report.ts';
import { ProfileTooShort, ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';
import { cutProfileText, profileText } from '#tests/helpers/gpu-profiles.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * Reads the JSON `profile gpu` printed.
 */
const decodeReport = Schema.decodeEffect(Schema.fromJsonString(GpuReport));

/**
 * Runs `profile gpu` over a profile of the text, with the flags given: the profile's file, the processes started and
 * how the run ended.
 */
const profileRun = Effect.fnUntraced(function* (text: string, flags: readonly string[] = []) {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'Profile.csv': text,
  });

  const file = path.join(folder, 'Profile.csv');
  const { lines, result } = yield* runStage(['profile', 'gpu', file, ...flags]);

  return {
    file,
    lines,
    result,
  };
});

/**
 * The frame the engine ends a profile with, which holds no pass yet.
 */
const LAST_ROW = {
  frame: 90,
  gpu: 80,
  passes: [0, 0, 0],
};

/**
 * Three frames of one setting, the shadows' pass running from the second on, and the last frame.
 */
const PLAIN_ROWS = [
  {
    frame: 30,
    gpu: 25,
    passes: [5, 2],
  },
  {
    frame: 32,
    gpu: 27,
    passes: [6, 1, 9],
  },
  {
    frame: 34,
    gpu: 26,
    passes: [7, 3, 8],
  },
  LAST_ROW,
];

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Profile command', (it) => {
  it.effect('profile gpu prints, as JSON, how many frames hold passes, their median frame time and GPU total and the median of every pass, the costliest first, starting nothing', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* profileRun(profileText(PLAIN_ROWS));
      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(Array.join(Array.map(printed, globalThis.String), '\n'));

      const passesMs = {
        MegaLights: 6,
        ShadowDepths: 8,
        Unaccounted: 2,
      };

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(report, {
        frames: 3,
        variants: [
          {
            frameMs: 32,
            frames: 3,
            gpuMs: 26,
            passesMs,
          },
        ],
      });
      assert.deepStrictEqual(
        Array.flatMap(report.variants, (variant) => {
          return Record.keys(variant.passesMs);
        }),
        ['ShadowDepths', 'MegaLights', 'Unaccounted'],
      );
    });
  });

  it.effect('profile gpu passes where as many frames hold passes as --frames asks for, and fails with ProfileTooShort, naming both counts, where fewer do', () => {
    return Effect.gen(function* () {
      const enough = yield* profileRun(profileText(PLAIN_ROWS), ['--frames', '3']);
      const { file, result } = yield* profileRun(profileText(PLAIN_ROWS), ['--frames', '4']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assertSuccess(enough.result, undefined);
      deepStrictEqual(
        failure,
        ProfileTooShort.make({
          message: `${file} holds the GPU's passes of 3 frames, fewer than the 4 asked for: profile more frames, since the last two or three of a profile never hold any.`,
        }),
      );
    });
  });

  it.effect('profile gpu fails with ProfileTooShort where no frame holds passes, though no number is asked for', () => {
    return Effect.gen(function* () {
      const { file, result } = yield* profileRun(profileText([LAST_ROW]));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ProfileTooShort.make({
          message: `${file} holds the GPU's passes of 0 frames, fewer than the 1 asked for: profile more frames, since the last two or three of a profile never hold any.`,
        }),
      );
    });
  });

  it.effect('profile gpu fails with ProfileUnreadable, saying that the run ended before the profile closed, where the header of every column is missing at the end', () => {
    return Effect.gen(function* () {
      const { file, result } = yield* profileRun(cutProfileText(PLAIN_ROWS));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ProfileUnreadable.make({
          message: `${file} ends without the header of all its columns, which the engine writes as it closes a profile: the run ended before that, by a crash or before the frames it was to profile were over, and its last frames are lost. Profile again, and let the run end only once its log says "Capture Ended".`,
        }),
      );
    });
  });

  it.effect('profile gpu fails with ProfileUnreadable, naming the switch, where no column of the profile is a pass of the GPU', () => {
    return Effect.gen(function* () {
      const { file, result } = yield* profileRun('EVENTS,FrameTime,GPUTime\n,30,25\nEVENTS,FrameTime,GPUTime\n[HasHeaderRowAtEnd],1\n');
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ProfileUnreadable.make({
          message: `${file} has no column of a GPU pass (GPU/…): record the profile with -csvGpuStats.`,
        }),
      );
    });
  });

  it.effect.each([
    {
      message: 'holds "nan" for GPU/MegaLights in line 3, where the engine writes a time: profile again.',
      text: 'EVENTS,FrameTime,GPUTime,GPU/MegaLights\n,30,25,5\n,30,25,nan\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'a time is no number, as the engine prints one it could not measure',
    },
    {
      message: 'holds "Infinity" for GPUTime in line 3, where the engine writes a time: profile again.',
      text: 'EVENTS,FrameTime,GPUTime,GPU/MegaLights\n,30,25,5\n,30,Infinity,5\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'a time is infinite',
    },
    {
      message: 'holds "NaN" for FrameTime in line 2, where the engine writes a time: profile again.',
      text: 'EVENTS,FrameTime,GPUTime,GPU/MegaLights\n,NaN,25,5\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'a time is the number that is none',
    },
    {
      message: 'holds "0x10" for GPU/MegaLights in line 2, where the engine writes a time: profile again.',
      text: 'EVENTS,FrameTime,GPUTime,GPU/MegaLights\n,30,25,0x10\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'a time is written in hexadecimal',
    },
    {
      message: 'holds "1e3" for GPU/MegaLights in line 2, where the engine writes a time: profile again.',
      text: 'EVENTS,FrameTime,GPUTime,GPU/MegaLights\n,30,25,1e3\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'a time has an exponent, which the engine writes none with',
    },
    {
      message: 'holds "-5" for GPU/MegaLights in line 2, where the engine writes a time: profile again.',
      text: 'EVENTS,FrameTime,GPUTime,GPU/MegaLights\n,30,25,-5\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'a time is negative',
    },
    {
      message: 'has no column GPUTime: record the profile with -csvGpuStats.',
      text: 'EVENTS,FrameTime,GPU/MegaLights\n,30,5\nEVENTS,FrameTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n',
      what: 'the column of the GPU total is missing',
    },
  ])('profile gpu fails with ProfileUnreadable, naming the column, rather than count 0 ms, where $what', ({ message, text }) => {
    return Effect.gen(function* () {
      const { file, result } = yield* profileRun(text);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        ProfileUnreadable.make({
          message: `${file} ${message}`,
        }),
      );
    });
  });

  it.effect('profile gpu reads a frame whose event holds a quote as the engine writes it, bare, with no comma in it', () => {
    return Effect.gen(function* () {
      const { result } = yield* profileRun('EVENTS,FrameTime,GPUTime,GPU/MegaLights\n"Cmd: say "go,30,25,5\nEVENTS,FrameTime,GPUTime,GPU/MegaLights\n[HasHeaderRowAtEnd],1\n');
      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(Array.join(Array.map(printed, globalThis.String), '\n'));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(
        Array.map(report.variants, ({ frameMs, gpuMs }) => {
          return [frameMs, gpuMs];
        }),
        [[30, 25]],
      );
    });
  });
});
