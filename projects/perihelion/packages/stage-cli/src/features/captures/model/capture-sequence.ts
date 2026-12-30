import { between, SHOW_LENGTH } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Duration, Function, Number, Option, Result, Schema } from 'effect';

import { CaptureSequenceRefused } from '#src/features/captures/model/capture-failures.ts';
import type { FlashWarningControl } from '#src/features/captures/model/flash-warning.ts';

/**
 * Consecutive frames a capture writes: how many, and at what
 * rate, which is how far the show moves on from one to the next.
 */
export interface FrameSequence {
  readonly frameRate: number;
  readonly frames: number;
}

/**
 * What a command line gives of a sequence, each where given, and what it asks for
 * beside it: the seconds of frame times and the flash warning over the stage.
 */
interface SequenceFlags {
  readonly frameRate: Option.Option<number>;
  readonly perf: Option.Option<number>;
  readonly sequence: Option.Option<number>;
  readonly warning: Option.Option<FlashWarningControl>;
}

/**
 * The rate of a sequence whose capture names none, frames a second: about what the stage plays at on the M2 Max.
 */
export const DEFAULT_FRAME_RATE = 30;

/**
 * The rate of a sequence, frames a second: 1 to 240.
 */
export const FrameRate = Schema.Int.check(between(1, 240));

/**
 * The sequence the flags ask for, none where they ask for none. Fails with `CaptureSequenceRefused` where they also
 * measure frame times, which writing every frame to disk makes long, or show the flash warning, which the engine leaves
 * out of a sequence's frames, or give a frame rate without a sequence, which would be passed over in silence.
 */
export const requireSequence = ({ frameRate, perf, sequence, warning }: SequenceFlags): Result.Result<Option.Option<FrameSequence>, CaptureSequenceRefused> => {
  if (Option.isNone(sequence)) {
    if (Option.isSome(frameRate)) {
      return Result.fail(
        CaptureSequenceRefused.make({
          message: 'A --frame-rate is the rate of a sequence: give --sequence, how many frames to write, too.',
        }),
      );
    }

    return Result.succeedNone;
  }

  if (Option.isSome(perf)) {
    return Result.fail(
      CaptureSequenceRefused.make({
        message: 'A sequence writes every frame to disk as it renders it, so its frame times are not the show’s: measure them with --perf in a capture without --sequence.',
      }),
    );
  }

  if (Option.isSome(warning)) {
    return Result.fail(
      CaptureSequenceRefused.make({
        message: 'The frames of a sequence show the stage without the flash warning over it: capture the --warning without --sequence.',
      }),
    );
  }

  return Result.succeedSome({
    frameRate: Option.getOrElse(frameRate, Function.constant(DEFAULT_FRAME_RATE)),
    frames: sequence.value,
  });
};

/**
 * The folder of a capture's sequence, in the captures folder.
 */
export const sequenceFolder = (name: string) => {
  return `${name}.frames`;
};

/**
 * The first frame of the CSV profile the engine runs a console command at (`-csvExecCmds`).
 */
const FIRST_FRAME = 1;

/**
 * How many frames of the show pass before the profile's frame 1, as measured: the kick of the beat at 40.3125 s shows
 * from the frame `MovieFrame00010` on in a sequence that plays from 40 s at 30 frames a second.
 */
const FRAMES_BEFORE = 1;

/**
 * How many frames of the profile pass before the image settles: that of the first command, then `Agent.Capture` finds
 * the world, freezes it and waits for the shaders, a frame each.
 */
const FREEZING_FRAMES = FIRST_FRAME + 3;

/**
 * How many frames after the last of a held sequence the settled frame
 * is taken, so that the engine is done with the sequence's own files.
 */
const STILL_AFTER = 7;

/**
 * How many frames after it is asked for a settled frame and its record are written by.
 */
export const FRAMES_AFTER = 40;

/**
 * The frame of the profile the image has settled by for the given frames, which the first of a sequence's frames is.
 */
export const settledFrame = (settleFrames: number) => {
  return settleFrames + FREEZING_FRAMES;
};

/**
 * How long a playing sequence's run plays before the sequence's first frame, seconds.
 */
const secondsBefore = (settleFrames: number, { frameRate }: FrameSequence) => {
  return (FRAMES_BEFORE + settledFrame(settleFrames)) / frameRate;
};

/**
 * The moment of the Score a playing sequence's run starts at, so that the sequence's first frame shows the moment
 * asked: as long before it as the frames until then last, round the loop where the Score has not that much before it.
 */
export const playedInFrom = (seconds: number, settleFrames: number, sequence: FrameSequence) => {
  const loop = Duration.toSeconds(SHOW_LENGTH);

  return Number.round((seconds - secondsBefore(settleFrames, sequence) + loop) % loop, 6);
};

/**
 * The moment of the Opening a playing sequence's run starts at, so that the sequence's first
 * frame shows the moment asked. Nothing comes before the Opening, so a sequence of its first
 * moments starts with it, and its first frame shows the moment the image has settled by.
 */
export const openedInFrom = (seconds: number, settleFrames: number, sequence: FrameSequence) => {
  return Number.round(Number.max(seconds - secondsBefore(settleFrames, sequence), 0), 6);
};

/**
 * A film of the Opening that cannot start at the second asked: the second its first frame shows, and the most
 * frames the image could settle for to start at the one asked, none where even a single one is too many.
 */
interface LateSequence {
  readonly fittingFrames: Option.Option<number>;
  readonly seconds: number;
}

/**
 * How late a playing sequence of the Opening starts, none where
 * its first frame shows the moment asked ({@link openedInFrom}).
 */
export const lateSequence = (seconds: number, settleFrames: number, sequence: FrameSequence): Option.Option<LateSequence> => {
  const earliest = Number.round(secondsBefore(settleFrames, sequence), 3);

  if (earliest <= seconds) {
    return Option.none();
  }

  // Rounded first, since a second times the rate can come out just below the whole frame it is.
  const framesBefore = Math.floor(Number.round(seconds * sequence.frameRate, 6));

  return Option.some({
    fittingFrames: Option.liftPredicate(framesBefore - FRAMES_BEFORE - settledFrame(0), Number.isGreaterThan(0)),
    seconds: earliest,
  });
};

/**
 * What a sequence's run is made from: the name of its capture and the captures
 * folder, whether the Score plays on, and how many frames the image settles for.
 */
interface SequenceRun {
  readonly captures: string;
  readonly isPlaying: boolean;
  readonly name: string;
  readonly settleFrames: number;
}

/**
 * The console commands of a sequence's run, each at its frame (`<frame>:<command>`). A held sequence freezes the world
 * at the first frame as a capture of one frame does (`Agent.Capture`), writes its frames once the image settled, and
 * takes the settled frame after them, so only the renderer changes from frame to frame; a playing one waits for the
 * shaders at the first frame, lets the world run through its frames and freezes it for the settled frame alone.
 */
const commandsOf = ({ isPlaying, name, settleFrames }: SequenceRun, { frames }: FrameSequence) => {
  const start = settledFrame(settleFrames);
  const end = start + frames;
  const dump = `${start}:r.DumpingMovie ${frames}`;

  if (isPlaying) {
    return `${FIRST_FRAME}:Agent.WaitForAsyncWork,${dump},${end}:Agent.Capture ${name} 1`;
  }

  return `${FIRST_FRAME}:Agent.Capture ${name} ${end + STILL_AFTER},${dump}`;
};

/**
 * The switches of a run that writes a sequence (`r.DumpingMovie`, which writes each rendered frame as
 * `MovieFrame<number>.png` into the folder of the engine's screenshots, set here to the sequence's own)
 * and its capture's settled frame, then quits with the end of the CSV profile, whose frame count its
 * console commands are placed by (`-csvExecCmds`). A console command starts the profile, since
 * `-csvCaptureFrames=` starts one before the engine knows its project, which then writes every file it
 * would save in the project's `Saved` into the user's own folder. Every frame moves the world on by one
 * frame of the sequence's rate, however long it takes to render and write (`-Deterministic -FPS=`).
 */
export const sequenceSwitches = (run: SequenceRun, sequence: FrameSequence): readonly string[] => {
  return [
    '-Deterministic',
    `-FPS=${sequence.frameRate}`,
    `-ini:Engine:[/Script/Engine.Engine]:GameScreenshotSaveDirectory=(Path="${run.captures}/${sequenceFolder(run.name)}")`,
    `-ExecCmds=csvprofile frames=${settledFrame(run.settleFrames) + sequence.frames + FRAMES_AFTER}`,
    '-ExitAfterCsvProfiling',
    `-csvExecCmds=${commandsOf(run, sequence)}`,
  ];
};
