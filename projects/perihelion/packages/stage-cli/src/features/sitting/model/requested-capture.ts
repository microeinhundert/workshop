import { Array, Option, Result, type Schema } from 'effect';

import { type CaptureRequest, takenAt } from '#src/features/captures/model/capture-request.ts';
import { requireHeardInOpening } from '#src/features/sitting/model/programming-requests.ts';
import { CaptureRequestsRefused } from '#src/features/sitting/model/sitting-failures.ts';
import { FIRST_PICTURE, isFirstPicture, type Sitting } from '#src/features/sitting/model/sitting.ts';

/**
 * The flags of a capture that a picture of a sitting cannot have, where the request gives them.
 */
const unfitFlags = ({ isPlaying, perfSeconds, score, sequence, warning }: CaptureRequest): readonly string[] => {
  return Array.getSomes([isPlaying ? Option.some('--playing') : Option.none(), Option.as(perfSeconds, '--perf'), Option.as(score, '--score'), Option.as(sequence, '--sequence'), Option.as(warning, '--warning')]);
};

/**
 * The sitting of the one picture a capture is, with the requests sent before it.
 */
const sittingOf = (request: CaptureRequest, requests: readonly Schema.JsonObject[]): Sitting => {
  return {
    pictures: [
      {
        frames: request.frames,
        name: request.name,
        requests,
        scene: Option.none(),
        taken: takenAt(request),
      },
    ],
    placement: request,
    resolution: request.resolution,
  };
};

/**
 * The sitting of one picture that takes a capture of a stage that was sent the requests.
 * Fails with `CaptureRequestsRefused` where the capture also asks for what only a run
 * started for it alone gives (the Show playing on from its start, frame times, a sequence
 * or the flash warning), and where it is of the Opening and a request programs the stage.
 */
export const requireRequestable = (request: CaptureRequest, requests: readonly Schema.JsonObject[]): Result.Result<Sitting, CaptureRequestsRefused> => {
  const unfit = unfitFlags(request);

  if (Array.isReadonlyArrayNonEmpty(unfit)) {
    return Result.fail(
      CaptureRequestsRefused.make({
        message: `A capture with --request holds one moment and takes one frame of it: leave out ${Array.join(unfit, ', ')}. For a picture the Show plays into, give its plan to \`npm run unreal:sitting\`.`,
      }),
    );
  }

  if (isFirstPicture(request.name)) {
    return Result.fail(
      CaptureRequestsRefused.make({
        message: `Give the capture another --name than ${FIRST_PICTURE}, which every run with requests takes first and throws away.`,
      }),
    );
  }

  const heard = Option.isSome(request.opening) ? requireHeardInOpening(requests) : Result.void;

  return Result.map(heard, () => {
    return sittingOf(request, requests);
  });
};
