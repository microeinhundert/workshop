import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Function, Option } from 'effect';

import { frameFile, measurementFile, recordFile } from '#src/features/captures/model/capture-file-names.ts';
import { measurementSwitches } from '#src/features/captures/model/capture-measurement.ts';
import { type FrameSequence, lateSequence, playedInFrom, sequenceSwitches, startedInFrom } from '#src/features/captures/model/capture-sequence.ts';
import type { FlashWarningControl } from '#src/features/captures/model/flash-warning.ts';
import { planPointText } from '#src/features/placement/model/plan-point.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { LAUNCH_SECOND } from '#src/features/placement/model/stage-launch.ts';
import type { StagePlacement } from '#src/features/placement/model/stage-placement.ts';
import { type ScorePlacement, scoreSwitches } from '#src/features/served-folder/model/score-placement.ts';

/**
 * What a capture records, and where it places the stage for it: its name, the resolution of its frame
 * and, where given, how many seconds of frame times it measures after the frame; how many frames the
 * image settles for before it is written, which quiets the temporal history the more there are, and,
 * where given, the sequence of frames it writes beside the settled one; the View it is watched from by
 * the name `--view` takes, where no camera is placed by hand; the Score it shows, where that is not
 * the built-in one; and, where the flash warning is to stand over the stage, the control it opens on.
 */
export interface CaptureRequest extends StagePlacement {
  readonly frames: number;
  readonly name: string;
  readonly perfSeconds: Option.Option<number>;
  readonly resolution: Resolution;
  readonly score: Option.Option<ScorePlacement>;
  readonly sequence: Option.Option<FrameSequence>;
  readonly view: StageView;
  readonly warning: Option.Option<FlashWarningControl>;
}

/**
 * What the frame of a capture is taken through, each value as the flag of its
 * name takes it: the camera placed by hand, whatever the View, or else the View.
 */
export const takenThrough = ({ camera, view }: Pick<CaptureRequest, 'camera' | 'view'>) => {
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
 * The second of the Show a capture is taken from: the one asked, or else the one the stage launches at.
 */
const secondOf = ({ seconds }: CaptureRequest) => {
  return Option.getOrElse(seconds, Function.constant(LAUNCH_SECOND));
};

/**
 * When a capture is taken, each value as the flag of its name takes it: the second of the Opening and whose name it
 * shows, where one is given, or else the second of the Show ({@link secondOf}); and whether the Show plays on from
 * there, so that the frame shows a later moment, or is held.
 */
const takenWhen = (request: CaptureRequest) => {
  if (Option.isNone(request.opening)) {
    return {
      playing: request.isPlaying || Option.isNone(request.seconds),
      seconds: secondOf(request),
    };
  }

  const { artist, seconds } = request.opening.value;

  const named = Option.match(artist, {
    onNone: Function.constant({}),
    onSome: (name) => {
      return {
        artist: name,
      };
    },
  });

  return {
    ...named,
    opening: seconds,
    playing: request.isPlaying,
  };
};

/**
 * Where and when a capture is taken, as its record says it: what the frame is taken
 * through ({@link takenThrough}), the moment it is taken from ({@link takenWhen}),
 * and the Score with its Track and music, where that is not the built-in one.
 */
export const takenAt = (request: CaptureRequest) => {
  return {
    ...takenThrough(request),
    ...takenWhen(request),
    ...Option.getOrElse(request.score, Function.constant({})),
  };
};

/**
 * Where a capture's run places the stage: as asked, but for a sequence that plays on, whose
 * run starts earlier than the moment it is taken from, so that its first frame shows it.
 */
export const capturePlacement = (request: CaptureRequest): StagePlacement => {
  const { frames, isPlaying, opening, score, sequence } = request;

  if (!isPlaying || Option.isNone(sequence)) {
    return request;
  }

  if (Option.isNone(opening)) {
    // The built-in Show goes round, and one of a Score ends.
    const startIn = Option.isSome(score) ? startedInFrom : playedInFrom;

    return {
      ...request,
      seconds: Option.some(startIn(secondOf(request), frames, sequence.value)),
    };
  }

  return {
    ...request,
    opening: Option.some({
      ...opening.value,
      seconds: startedInFrom(opening.value.seconds, frames, sequence.value),
    }),
  };
};

/**
 * What a film starts in that has nothing before its beginning, and the second of that it is asked from: the Opening,
 * or the Score that is loaded; none for the built-in Show, which goes round.
 */
const filmStart = (request: CaptureRequest) => {
  return Option.orElse(
    Option.map(request.opening, ({ seconds }) => {
      return {
        seconds,
        shown: 'the Opening',
      };
    }),
    () => {
      return Option.as(request.score, {
        seconds: secondOf(request),
        shown: 'the Score',
      });
    },
  );
};

/**
 * What a person is told of a film of the Opening or of a Score whose first frame
 * shows a later second than the one asked, with what to ask for instead; none for any
 * other capture. It is no refusal, since a film from second 0 always starts late.
 */
export const lateStart = (request: CaptureRequest): Option.Option<string> => {
  const { frames, isPlaying, sequence } = request;

  if (!isPlaying) {
    return Option.none();
  }

  return Option.gen(function* () {
    const { seconds, shown } = yield* filmStart(request);
    const late = yield* lateSequence(seconds, frames, yield* sequence);

    const remedy = Option.match(late.fittingFrames, {
      onNone: () => {
        return `No --frames is few enough to start at ${seconds} s.`;
      },
      onSome: (fitting) => {
        return `To start at ${seconds} s, let it settle for ${fitting} --frames at most.`;
      },
    });

    return `The first frame will show ${shown} at ${late.seconds} s, not at ${seconds} s: ${shown} plays while the image settles for ${frames} frames, and nothing comes before it. ${remedy}`;
  });
};

/**
 * The switches that have the stage load the Score a capture shows ({@link scoreSwitches}), none for the built-in one.
 */
export const loadedSwitches = ({ score }: CaptureRequest): readonly string[] => {
  return Option.match(score, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: scoreSwitches,
  });
};

/**
 * The switches of the capture itself: one frame settled for the frames asked (`-AgentCaptureFrames=`)
 * and, where asked, the flash warning in it (`-PerihelionWarning=`), then the end of the run; those
 * that take frame times after the frame too ({@link measurementSwitches}); or, for a sequence, those
 * that write its frames into the captures folder too ({@link sequenceSwitches}).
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

  const shown = Option.map(warning, (control) => {
    return `-PerihelionWarning=${control}`;
  });

  const taken = Option.match(perfSeconds, {
    onNone: () => {
      return [`-AgentCapture=${name}`, `-AgentCaptureFrames=${frames}`, '-AgentCaptureExit'];
    },
    onSome: (seconds) => {
      return measurementSwitches({
        name,
        seconds,
        settleFrames: frames,
      });
    },
  });

  return Array.appendAll(Option.toArray(shown), taken);
};

/**
 * The files a capture writes into the captures folder: its frame, the
 * frame's record and, where frame times are measured, their record.
 */
export const captureFiles = ({ name, perfSeconds }: CaptureRequest): readonly string[] => {
  const measured = Option.as(perfSeconds, measurementFile(name));

  return Array.appendAll([frameFile(name), recordFile(name)], Option.toArray(measured));
};
