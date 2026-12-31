import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertNone, assertSome, assertSuccess } from '@effect/vitest/utils';
import { Option, Result } from 'effect';

import { CaptureSequenceRefused } from '#src/features/captures/model/capture-failures.ts';
import { capturePlacement, type CaptureRequest, captureSwitches, lateStart } from '#src/features/captures/model/capture-request.ts';
import { requireSequence } from '#src/features/captures/model/capture-sequence.ts';
import type { FlashWarningControl } from '#src/features/captures/model/flash-warning.ts';
import { CameraUnplaced } from '#src/features/placement/model/placement-failures.ts';
import { type CameraFlags, requireCameraPlacement } from '#src/features/placement/model/stage-placement.ts';

/**
 * Flags that place a camera without the point it looks at.
 */
const HALF_A_CAMERA: CameraFlags = {
  camera: Option.some({
    across: -7.6,
    toward: 2.8,
    up: 2.1,
  }),
  focalLength: Option.none(),
  target: Option.none(),
};

/**
 * A sequence of 60 frames of the moment 16.25 s, 30 a second, once the image settled for the engine's own 30 frames.
 */
const SEQUENCE: CaptureRequest = {
  areFlashesSoftened: false,
  camera: Option.none(),
  frames: 30,
  isPlaying: false,
  name: 'floor',
  opening: Option.none(),
  perfSeconds: Option.none(),
  resolution: {
    height: 1080,
    width: 1920,
  },
  score: Option.none(),
  seconds: Option.some(16.25),
  sequence: Option.some({
    frameRate: 30,
    frames: 60,
  }),
  settings: [],
  view: 'floor',
  viewName: Option.none(),
  warning: Option.none(),
};

/**
 * A playing sequence from a second of the Opening on, once the image settled for the frames.
 */
const openingFilm = (seconds: number, frames: number): CaptureRequest => {
  return {
    ...SEQUENCE,
    frames,
    isPlaying: true,
    opening: Option.some({
      artist: Option.some('Björk'),
      seconds,
    }),
    seconds: Option.none(),
  };
};

/**
 * Where the run of a playing sequence starts that is asked for from a second of the Opening on.
 */
const openedAt = (seconds: number) => {
  const { opening } = capturePlacement(openingFilm(seconds, SEQUENCE.frames));

  return opening;
};

describe('Capture request', () => {
  it('captureSwitches has the engine freeze the world at the first frame, write the frames of a held sequence once the image settled, take the settled frame after them and end with its profile', () => {
    assert.deepStrictEqual(captureSwitches(SEQUENCE, '/stage/Saved/Agent'), [
      '-Deterministic',
      '-FPS=30',
      '-ini:Engine:[/Script/Engine.Engine]:GameScreenshotSaveDirectory=(Path="/stage/Saved/Agent/floor.frames")',
      '-ExecCmds=csvprofile frames=134',
      '-ExitAfterCsvProfiling',
      '-csvExecCmds=1:Agent.Capture floor 101,34:r.DumpingMovie 60',
    ]);
  });

  it('captureSwitches lets the world of a playing sequence run until its frames are written, and freezes it only for the settled frame after them', () => {
    const switches = captureSwitches(
      {
        ...SEQUENCE,
        isPlaying: true,
      },
      '/stage/Saved/Agent',
    );

    assert.include(switches, '-csvExecCmds=1:Agent.WaitForAsyncWork,34:r.DumpingMovie 60,94:Agent.Capture floor 1');
  });

  it('capturePlacement starts a playing sequence as long before its moment as the image settles, so that its first frame shows the moment', () => {
    const { seconds } = capturePlacement({
      ...SEQUENCE,
      isPlaying: true,
    });

    assertSome(seconds, 15.083333);
  });

  it('capturePlacement starts a playing sequence of an early moment at the end of the Score, which loops into its start', () => {
    const { seconds } = capturePlacement({
      ...SEQUENCE,
      isPlaying: true,
      seconds: Option.some(0),
    });

    assertSome(seconds, 88.833333);
  });

  it('capturePlacement starts a playing sequence with no moment asked so that its first frame shows where the stage launches', () => {
    const { seconds } = capturePlacement({
      ...SEQUENCE,
      isPlaying: true,
      seconds: Option.none(),
    });

    assertSome(seconds, 1.633333);
  });

  it('capturePlacement starts a playing sequence of the Opening as long before its moment as the image settles, and with the Opening where nothing comes before it', () => {
    assertSome(openedAt(12), {
      artist: Option.some('Björk'),
      seconds: 10.833333,
    });
    assertSome(openedAt(0.5), {
      artist: Option.some('Björk'),
      seconds: 0,
    });
  });

  it('lateStart tells which second a film of the Opening starts at where the image settles for longer than the second asked, and for how many frames it may', () => {
    assertSome(
      lateStart(openingFilm(5.4, 240)),
      'The first frame will show the Opening at 8.167 s, not at 5.4 s: the Opening plays while the image settles for 240 frames, and nothing comes before it. To start at 5.4 s, let it settle for 157 --frames at most.',
    );
    assertSome(lateStart(openingFilm(0, 30)), 'The first frame will show the Opening at 1.167 s, not at 0 s: the Opening plays while the image settles for 30 frames, and nothing comes before it. No --frames is few enough to start at 0 s.');
  });

  it('lateStart names a number of frames that starts the film at the second asked', () => {
    assertNone(lateStart(openingFilm(5.4, 157)));
    assert.isTrue(Option.isSome(lateStart(openingFilm(5.4, 158))));
  });

  it('a film of a Score that is loaded starts with it at the earliest, and lateStart says so', () => {
    const film: CaptureRequest = {
      ...SEQUENCE,
      isPlaying: true,
      score: Option.some({
        music: 'the music',
        score: 'the Score',
        track: 'the Track',
      }),
      seconds: Option.some(0.5),
    };

    assertSome(capturePlacement(film).seconds, 0);
    assertSome(lateStart(film), 'The first frame will show the Score at 1.167 s, not at 0.5 s: the Score plays while the image settles for 30 frames, and nothing comes before it. To start at 0.5 s, let it settle for 10 --frames at most.');
  });

  it('lateStart says nothing of a held film of the Opening or of one of the Show, which start at the moment asked', () => {
    assertNone(
      lateStart({
        ...openingFilm(0, 240),
        isPlaying: false,
      }),
    );
    assertNone(
      lateStart({
        ...SEQUENCE,
        isPlaying: true,
        seconds: Option.some(0),
      }),
    );
  });

  it('requireSequence refuses frame times beside a sequence, and a frame rate without one', () => {
    const none = {
      frameRate: Option.none<number>(),
      perf: Option.none<number>(),
      sequence: Option.none<number>(),
      warning: Option.none<FlashWarningControl>(),
    };

    assertSuccess(requireSequence(none), Option.none());
    assertSuccess(
      requireSequence({
        ...none,
        sequence: Option.some(60),
      }),
      Option.some({
        frameRate: 30,
        frames: 60,
      }),
    );
    assertFailure(
      requireSequence({
        ...none,
        perf: Option.some(20),
        sequence: Option.some(60),
      }),
      CaptureSequenceRefused.make({
        message: 'A sequence writes every frame to disk as it renders it, so its frame times are not the show’s: measure them with --perf in a capture without --sequence.',
      }),
    );
    assertFailure(
      requireSequence({
        ...none,
        frameRate: Option.some(60),
      }),
      CaptureSequenceRefused.make({
        message: 'A --frame-rate is the rate of a sequence: give --sequence, how many frames to write, too.',
      }),
    );
  });

  it('requireCameraPlacement fails with CameraUnplaced for a camera without its target', () => {
    assertFailure(
      requireCameraPlacement(HALF_A_CAMERA),
      CameraUnplaced.make({
        message: 'A camera placed by hand needs both --camera, where it stands, and --target, what it looks at.',
      }),
    );
  });

  it('requireCameraPlacement builds a failure of its own for every call, so no failure carries the annotations of an earlier one', () => {
    const first = requireCameraPlacement(HALF_A_CAMERA).pipe(Result.flip, Result.getOrThrow);
    const second = requireCameraPlacement(HALF_A_CAMERA).pipe(Result.flip, Result.getOrThrow);

    assert.notStrictEqual(first, second);
  });
});
