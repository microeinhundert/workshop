import { Degrees, PitchDegrees, Rate, RemoteControl, StageRemote, TransportSeconds, ViewZoom } from '@microeinhundert/perihelion-remote-control';
import { Array, DateTime, Duration, Effect, FileSystem, Function, Option, Schedule, Schema } from 'effect';

import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';
import { RemoteRequestFailed } from '#src/features/remote/model/remote-failures.ts';
import { lateFor, type PictureReady } from '#src/features/sitting/model/ready-pictures.ts';
import { PICTURE_TIME, picturesBegun, type Scene, type SittingPicture } from '#src/features/sitting/model/sitting.ts';

/**
 * Reads the reason in a refusal's body.
 */
const decodeReason = Schema.decodeUnknownOption(
  Schema.Struct({
    errorMessage: Schema.String,
  }),
);

/**
 * The failure of the command line for one of the client, saying which picture it was for.
 */
const failedFor = (name: string) => {
  return ({ message }: { readonly message: string }) => {
    return RemoteRequestFailed.make({
      message: `The picture ${name} could not be taken: ${message}`,
    });
  };
};

/**
 * Sends a request as it is written. Fails with `RemoteRequestFailed`, with the stage's reason, where it is refused.
 */
const sendRequest = Effect.fnUntraced(function* (name: string, body: Schema.JsonObject, index: number) {
  const remoteControl = yield* RemoteControl;

  const answer = yield* remoteControl
    .send({
      body: Option.some(body),
      route: '/remote/object/call',
      verb: 'PUT',
    })
    .pipe(Effect.mapError(failedFor(name)));

  if (answer.status !== 200) {
    const reason = Option.match(Option.flatMap(answer.body, decodeReason), {
      onNone: Function.constant('no reason given'),
      onSome: ({ errorMessage }) => {
        return errorMessage;
      },
    });

    return yield* RemoteRequestFailed.make({
      message: `The picture ${name} could not be taken: the stage refused its request ${index + 1} with ${answer.status}: ${reason}`,
    });
  }
});

/**
 * Sends the Show to a second, held there or playing on.
 */
const moveShow = Effect.fnUntraced(function* (seconds: number, isPlaying: boolean) {
  const stageRemote = yield* StageRemote;

  yield* stageRemote.setTransport({
    isPlaying,
    rate: Rate.make(1),
    seconds: TransportSeconds.make(seconds),
  });
});

/**
 * Sends the stage to a picture's scene, with everything programmed for the one before it released.
 */
const setScene = Effect.fnUntraced(function* ({ playedFrom, seconds, view, zoom }: Scene) {
  const stageRemote = yield* StageRemote;

  yield* stageRemote.release({});
  yield* stageRemote.setView({
    pitch: PitchDegrees.make(0),
    view,
    yaw: Degrees.make(0),
    zoom: ViewZoom.make(zoom),
  });
  yield* moveShow(Option.getOrElse(playedFrom, Function.constant(seconds)), false);
});

/**
 * When each picture was begun so far, from the log the engine is writing.
 */
const begunIn = (log: string) => {
  return Effect.map(readRunLog(log), picturesBegun);
};

/**
 * How often the run is looked at for what it wrote.
 */
const LOOK_EVERY = Schedule.spaced(Duration.millis(250));

/**
 * Waits until the engine has written a file.
 */
export const untilWritten = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.exists(file);
  }).pipe(
    Effect.repeat({
      schedule: LOOK_EVERY,
      until: Function.identity<boolean>,
    }),
  );
};

/**
 * Waits until the picture at the index was begun.
 */
const untilBegun = (log: string, index: number) => {
  return begunIn(log).pipe(
    Effect.repeat({
      schedule: LOOK_EVERY,
      until: (begun) => {
        return begun.length > index;
      },
    }),
  );
};

/**
 * The turn of a picture in its run: the run's log, and which of
 * the run's pictures it is, the first that is thrown away counted.
 */
interface PictureTurn {
  readonly index: number;
  readonly log: string;
}

/**
 * Fails with `SittingLate` where the picture whose turn it is was begun already.
 */
const checkInTime = Effect.fnUntraced(function* ({ index, log }: PictureTurn, name: string) {
  const begun = yield* begunIn(log);

  if (begun.length > index) {
    return yield* lateFor(name);
  }
});

/**
 * Waits until the Show has to start from a second to reach the picture's own as that one
 * is begun. Fails with `SittingLate` where that moment has passed, since it would fall short.
 */
const untilStart = Effect.fnUntraced(function* ({ index, log }: PictureTurn, name: string, played: Duration.Duration) {
  const begun = yield* begunIn(log);
  const now = yield* DateTime.now;

  const untilNext = Option.match(Array.get(begun, index - 1), {
    onNone: Function.constant(Duration.zero),
    onSome: (before) => {
      return DateTime.distance(now, DateTime.addDuration(before, PICTURE_TIME));
    },
  });

  const wait = Duration.subtract(untilNext, played);

  if (Duration.isNegative(wait)) {
    return yield* lateFor(name);
  }

  yield* Effect.sleep(wait);
});

/**
 * Plays the Show from a second into the picture whose turn it is, so that it reaches the picture's own as that one is
 * begun, and reads the second it stood at then: the capture holds the world until it is written.
 */
const playInto = Effect.fnUntraced(function* (turn: PictureTurn, name: string, { from, seconds }: { readonly from: number; readonly seconds: number }) {
  const stageRemote = yield* StageRemote;

  yield* untilStart(turn, name, Duration.seconds(seconds - from));
  yield* Effect.mapError(moveShow(from, true), failedFor(name));

  const sentAt = yield* DateTime.now;

  yield* checkInTime(turn, name);
  yield* untilBegun(turn.log, turn.index);

  const stoodAt = yield* Effect.mapError(stageRemote.readProperty('Seconds'), failedFor(name));

  const ready: PictureReady = {
    sentAt,
    stoodAt: Option.some(stoodAt),
  };

  return ready;
});

/**
 * Makes the stage ready for the picture whose turn it is: sends it to the scene, then each request, in
 * their order, and plays the Show into the picture where its scene asks for it. Answers when all was sent
 * and where the Show stood. Fails with `SittingLate` where the picture was begun before all was sent.
 */
export const preparePicture = Effect.fn('preparePicture')(function* (turn: PictureTurn, { name, requests, scene }: SittingPicture) {
  if (Option.isSome(scene)) {
    yield* Effect.mapError(setScene(scene.value), failedFor(name));
  }

  yield* Effect.forEach(
    requests,
    (body, position) => {
      return sendRequest(name, body, position);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const sentAt = yield* DateTime.now;

  yield* checkInTime(turn, name);

  if (Option.isSome(scene) && Option.isSome(scene.value.playedFrom)) {
    return yield* playInto(turn, name, {
      from: scene.value.playedFrom.value,
      seconds: scene.value.seconds,
    });
  }

  const ready: PictureReady = {
    sentAt,
    stoodAt: Option.none(),
  };

  return ready;
});
