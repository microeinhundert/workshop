import { ViewZoom } from '@microeinhundert/perihelion-remote-control';
import { atLeast, StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Duration, Effect, Function, Option, Predicate, Schema, String } from 'effect';

import { CaptureName } from '#src/features/captures/model/capture-name.ts';
import { takenThrough } from '#src/features/captures/model/capture-request.ts';
import { PlacedSeconds, type StagePlacement } from '#src/features/placement/model/stage-placement.ts';
import { FIRST_PICTURE, isFirstPicture, PICTURE_TIME, type Scene, type SittingPicture } from '#src/features/sitting/model/sitting.ts';

/**
 * How many frames a picture settles for where its plan names none.
 */
const DEFAULT_FRAMES = 60;

/**
 * The most pictures of one sitting: a minute each, they end before the hour an unattended run is given.
 */
const MOST_PICTURES = 50;

/**
 * The longest the Show plays into a picture, which leaves the seconds the one before it takes to be written.
 */
const LONGEST_PLAYED = Duration.toSeconds(PICTURE_TIME) - 20;

/**
 * One picture of a plan: where, when and after which requests it is taken.
 */
const PlannedPicture = Schema.Struct({
  frames: Schema.Int.check(atLeast(1)).pipe(Schema.withDecodingDefaultKey(Effect.succeed(DEFAULT_FRAMES))),
  name: CaptureName.check(
    Schema.makeFilter(Predicate.not(isFirstPicture), {
      expected: `a name other than ${FIRST_PICTURE}, which every sitting takes first`,
    }),
  ),
  playedFrom: Schema.OptionFromOptionalKey(PlacedSeconds),
  requests: Schema.Array(Schema.JsonObject).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  seconds: PlacedSeconds,
  view: StageView,
  zoom: ViewZoom.pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
}).check(
  Schema.makeFilter(
    ({ playedFrom, seconds }) => {
      const from = Option.getOrElse(playedFrom, Function.constant(seconds - LONGEST_PLAYED));
      // In whole milliseconds: 64.4 - 24.4 is a little over 40.
      const played = Math.round((seconds - from) * 1000);

      return played > 0 && played <= LONGEST_PLAYED * 1000;
    },
    {
      expected: `a playedFrom before the picture's seconds, by ${LONGEST_PLAYED} at most`,
    },
  ),
);

/**
 * The plan of a sitting, as its file holds it: its pictures in the order they are taken.
 */
export const SittingPlan = Schema.Struct({
  pictures: Schema.Array(PlannedPicture).check(
    Schema.isBetweenLength(1, MOST_PICTURES, {
      expected: `1 to ${MOST_PICTURES} pictures`,
    }),
    Schema.makeFilter(
      (pictures) => {
        const names = Array.map(pictures, ({ name }) => {
          return String.toLowerCase(name);
        });

        return Array.dedupe(names).length === names.length;
      },
      {
        expected: 'pictures whose names differ by more than case',
      },
    ),
  ),
});

/**
 * The plan of a sitting.
 */
export type SittingPlan = typeof SittingPlan.Type;

/**
 * Where and when a picture of a plan is taken, as its record says it: through the camera
 * placed by hand, where the sitting has one, or else through its View at its zoom.
 */
const takenOf = ({ playedFrom, seconds, view, zoom }: Scene, camera: StagePlacement['camera']): Schema.JsonObject => {
  const zoomed = Option.match(camera, {
    onNone: Function.constant({
      zoom,
    }),
    onSome: Function.constant({}),
  });

  const played = Option.match(playedFrom, {
    onNone: Function.constant({}),
    onSome: (from) => {
      return {
        played_from: from,
      };
    },
  });

  return {
    ...takenThrough({
      camera,
      view,
    }),
    ...zoomed,
    ...played,
    playing: false,
    seconds,
  };
};

/**
 * The pictures of a plan, as a sitting takes them, through the camera placed by hand where it has one.
 */
export const plannedPictures = ({ pictures }: SittingPlan, camera: StagePlacement['camera']): readonly SittingPicture[] => {
  return Array.map(pictures, ({ frames, name, playedFrom, requests, seconds, view, zoom }) => {
    const scene: Scene = {
      playedFrom,
      seconds,
      view,
      zoom,
    };

    return {
      frames,
      name,
      requests,
      scene: Option.some(scene),
      taken: takenOf(scene, camera),
    };
  });
};
