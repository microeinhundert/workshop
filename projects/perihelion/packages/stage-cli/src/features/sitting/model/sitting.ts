import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, DateTime, Duration, Function, Option, pipe, Schema, SchemaTransformation, String } from 'effect';

import { frameFile, recordFile } from '#src/features/captures/model/capture-file-names.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import type { StagePlacement } from '#src/features/placement/model/stage-placement.ts';

/**
 * What a file of requests holds: the body of one to Remote Control's
 * `/remote/object/call`, or a list of them, each sent as it is written.
 */
export const RequestBodies = Schema.fromJsonString(Schema.Union([Schema.Array(Schema.JsonObject), Schema.JsonObject])).pipe(
  Schema.decodeTo(
    Schema.Array(Schema.JsonObject),
    SchemaTransformation.transform({
      decode: Array.ensure,
      encode: Function.identity,
    }),
  ),
);

/**
 * Where and when a picture is taken: its View and zoom, its second of the Show and, where the Show plays into that
 * second, the one it plays from. A device that has fired burns on in a held Show, so a picture of one is played into.
 */
export interface Scene {
  readonly playedFrom: Option.Option<number>;
  readonly seconds: number;
  readonly view: StageView;
  readonly zoom: number;
}

/**
 * One picture of a sitting: its name, how many frames it settles for, the scene the stage is sent to for it (none where
 * the run itself places the stage), the requests sent before it, and where and when it is taken as its record says it.
 */
export interface SittingPicture {
  readonly frames: number;
  readonly name: string;
  readonly requests: readonly Schema.JsonObject[];
  readonly scene: Option.Option<Scene>;
  readonly taken: Schema.JsonObject;
}

/**
 * Pictures taken one after the other in one run of the game, each of a stage that was sent its own requests.
 */
export interface Sitting {
  readonly pictures: readonly SittingPicture[];
  readonly placement: StagePlacement;
  readonly resolution: Resolution;
}

/**
 * How long each picture has, from the moment the one before it is taken: about 5 to
 * 10 seconds until that one is written, then the 360 frames the light needs after a
 * jump (`docs/agents/captures.md`), which the M2 Max draws in about 35 seconds.
 */
export const PICTURE_TIME = Duration.seconds(60);

/**
 * The picture a sitting takes first and throws away: once it is written, the
 * shaders are compiled, the servers answer and the engine's clock runs evenly.
 */
export const FIRST_PICTURE = 'sitting-start';

/**
 * Whether a name is that of the first picture, on a file system that may ignore the case of names.
 */
export const isFirstPicture = (name: string) => {
  return String.toLowerCase(name) === FIRST_PICTURE;
};

/**
 * How many frames the first picture settles for.
 */
const FIRST_FRAMES = 1;

/**
 * The console commands of a sitting: the first picture, then each of its own, a {@link PICTURE_TIME} apart, and the end
 * of the run after the last (`Perihelion.Alternate`, whose variants the pictures are).
 */
export const sittingCommands = ({ pictures }: Sitting): readonly string[] => {
  const captures = Array.map(pictures, ({ frames, name }) => {
    return `Agent.Capture ${name} ${frames}`;
  });

  return [`Perihelion.Alternate ${Duration.toSeconds(PICTURE_TIME)} 1 ${Array.join([`Agent.Capture ${FIRST_PICTURE} ${FIRST_FRAMES}`, ...captures], ' | ')}`];
};

/**
 * The files a sitting writes into the captures folder.
 */
export const sittingFiles = ({ pictures }: Sitting): readonly string[] => {
  const names = Array.map(pictures, ({ name }) => {
    return name;
  });

  return Array.flatMap([FIRST_PICTURE, ...names], (name) => {
    return [frameFile(name), recordFile(name)];
  });
};

/**
 * The start of the engine's log line for a variant that begins, with the parts of its moment, in UTC.
 */
const VARIANT_BEGAN = /^\[(\d{4})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2}):(\d{3})\].*Perihelion\.Alternate: variant \d+ \(/u;

/**
 * When each picture of a sitting was begun so far, the first included, as the run's log says it.
 */
export const picturesBegun = (logged: string): readonly DateTime.Utc[] => {
  return pipe(
    String.split(logged, '\n'),
    Array.map((line) => {
      return pipe(
        String.match(line, VARIANT_BEGAN),
        Option.flatMap(([, year, month, day, hour, minute, second, millisecond]) => {
          return DateTime.make(`${year}-${month}-${day}T${hour}:${minute}:${second}.${millisecond}Z`);
        }),
        Option.map(DateTime.toUtc),
      );
    }),
    Array.getSomes,
  );
};
