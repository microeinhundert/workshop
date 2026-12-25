import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Function, Option } from 'effect';

import { type FrameSequence, playedInFrom, sequenceSwitches } from '#src/shared/model/capture-sequence.ts';
import type { FlashWarningControl } from '#src/shared/model/flash-warning.ts';
import { planPointText } from '#src/shared/model/plan-point.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';
import { OPENING_SECOND } from '#src/shared/model/stage-opening.ts';
import type { StagePlacement } from '#src/shared/model/stage-placement.ts';

/**
 * What a capture records, and where it places the stage for it: its name, the resolution of its frame and, where
 * given, how many seconds of frame times it measures after the frame; how many frames the image settles for before it
 * is written, which quiets the temporal history the more there are, and, where given, the sequence of frames it writes
 * beside the settled one; the View it is watched from by the name `--view` takes, where no camera is placed by hand;
 * and, where the flash warning is to stand over the stage, the control it opens on.
 */
export interface CaptureRequest extends StagePlacement {
  readonly frames: number;
  readonly name: string;
  readonly perfSeconds: Option.Option<number>;
  readonly resolution: Resolution;
  readonly sequence: Option.Option<FrameSequence>;
  readonly view: StageView;
  readonly warning: Option.Option<FlashWarningControl>;
}

/**
 * What the frame of a capture is taken through, each value as the flag of its name takes it: the camera placed by hand,
 * whatever the View, or else the View.
 */
const takenThrough = ({ camera, view }: CaptureRequest) => {
  if (Option.isNone(camera)) {
    return {
      view,
    };
  }

  const { focalLength, position, target } = camera.value;

  return {
    camera: planPointText(position),
    focal_length: focalLength,
    target: planPointText(target),
  };
};

/**
 * The moment the first frame of a playing sequence shows where none is asked, seconds: the start of the Score.
 */
const SCORE_START = 0;

/**
 * The second of the Show a capture is taken from: the one asked, or else the start of the Score for a sequence that
 * plays on ({@link startOf}) and the stage's opening for any other.
 */
const secondOf = ({ isPlaying, seconds, sequence }: CaptureRequest) => {
  return Option.getOrElse(seconds, () => {
    if (isPlaying && Option.isSome(sequence)) {
      return SCORE_START;
    }

    return OPENING_SECOND;
  });
};

/**
 * Where and when a capture is taken, as its record says it: what the frame is taken through ({@link takenThrough}), the
 * second of the Show it is taken from ({@link secondOf}), and whether the Show plays on from there, so that the frame
 * shows a later moment, or is held.
 */
export const takenAt = (request: CaptureRequest) => {
  return {
    ...takenThrough(request),
    playing: request.isPlaying || Option.isNone(request.seconds),
    seconds: secondOf(request),
  };
};

/**
 * The moment of the Score a capture's run starts at, none where it names none: the moment asked, but for a sequence
 * that plays on, which starts earlier, so that its first frame shows the moment asked, the start of the Score where
 * none is.
 */
const startOf = ({ frames, isPlaying, seconds, sequence }: CaptureRequest) => {
  if (!isPlaying || Option.isNone(sequence)) {
    return seconds;
  }

  return Option.some(playedInFrom(Option.getOrElse(seconds, Function.constant(SCORE_START)), frames, sequence.value));
};

/**
 * Where a capture's run places the stage: as asked, from the moment its run starts at ({@link startOf}).
 */
export const capturePlacement = (request: CaptureRequest): StagePlacement => {
  return {
    ...request,
    seconds: startOf(request),
  };
};

/**
 * The switches of the capture itself: one frame settled for the frames asked (`-AgentCaptureFrames=`) and, where asked,
 * the frame times after it (`-AgentPerf=`) and the flash warning in it (`-PerihelionWarning=`), then the end of the
 * run; or, for a sequence, those that write its frames into the captures folder too ({@link sequenceSwitches}).
 */
export const captureSwitches = (request: CaptureRequest, captures: string): readonly string[] => {
  const { frames, isPlaying, name, perfSeconds, sequence, warning } = request;

  if (Option.isSome(sequence)) {
    return sequenceSwitches(
      {
        captures,
        isPlaying,
        name,
        settleFrames: frames,
      },
      sequence.value,
    );
  }

  const perf = Option.map(perfSeconds, (seconds) => {
    return `-AgentPerf=${seconds}`;
  });

  const shown = Option.map(warning, (control) => {
    return `-PerihelionWarning=${control}`;
  });

  return [...Option.toArray(shown), `-AgentCapture=${name}`, `-AgentCaptureFrames=${frames}`, ...Option.toArray(perf), '-AgentCaptureExit'];
};

/**
 * The files a capture writes into the captures folder: its frame, the frame's record and, where frame times are
 * measured, their record.
 */
export const captureFiles = (request: CaptureRequest): readonly string[] => {
  const perf = Option.as(request.perfSeconds, `${request.name}.perf.json`);

  return Array.appendAll([`${request.name}.png`, `${request.name}.json`], Option.toArray(perf));
};
