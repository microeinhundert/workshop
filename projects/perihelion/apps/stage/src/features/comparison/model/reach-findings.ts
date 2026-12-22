import type { UnrealView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Duration, Number, pipe, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import { ReachesIncomplete, ReachesUncompared } from '#src/features/comparison/model/comparison-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The Views a comparison is made from in turn: the rays are traced from each camera's own origin, and what the renderer
 * drops from its scene depends on the camera, so one View could hide a fault another shows.
 */
const VIEWS: readonly (typeof UnrealView.Encoded)[] = ['Floor', 'Crane', 'Hall'];

/**
 * The moment of the show the comparison starts at, seconds: the lasers are lit and the heads move from here on.
 */
export const REACHES_START = 4;

/**
 * How long each comparison has: a few frames for the View to stand and for the answer to come back.
 */
const COMPARISON = Duration.seconds(1.5);

/**
 * How often each View is compared: together they reach over the show's sheets, waves and chases to its 49th second.
 */
const ROUNDS = 10;

/**
 * The console command that compares the reaches from each View in turn while the show plays, and quits after the last.
 */
export const REACH_COMMANDS: readonly string[] = [
  `Perihelion.Alternate ${Duration.toSeconds(COMPARISON)} ${ROUNDS} ${Array.join(
    Array.map(VIEWS, (view) => {
      return `Perihelion.LightReach.Compare ${view}`;
    }),
    ' | ',
  )}`,
];

/**
 * The stage's line for one comparison, after the time and frame the engine puts first
 * (`Private/Light/LightReachCheck.cpp`).
 */
const FindingsLine = Schema.String.pipe(
  Schema.decodeTo(
    Schema.TemplateLiteralParser([
      Schema.String,
      "LogPerihelionStage: Display: The lights' reaches at ",
      Schema.String,
      ': of ',
      Schema.Int,
      ' rays ',
      Schema.Int,
      " end where the stage's triangles have it, ",
      Schema.Int,
      ' graze an edge and ',
      Schema.Int,
      ' are apart.',
    ]),
    SchemaTransformation.passthroughSupertype(),
  ),
);

/**
 * Reads a line as the stage's line for one comparison.
 */
const decodeFindingsLine = Schema.decodeOption(FindingsLine);

/**
 * What the comparisons of a run found: the rays compared in all and, for each moment, how many ended in the same place
 * by both, how many graze an edge, and how many are apart.
 */
export const ReachReport = Schema.Struct({
  moments: Schema.Array(
    Schema.Struct({
      apart: Schema.Int,
      grazing: Schema.Int,
      moment: Schema.String,
      rays: Schema.Int,
      same: Schema.Int,
    }),
  ),
  rays: Schema.Int,
});

/**
 * A report as its type.
 */
type ReachReport = typeof ReachReport.Type;

/**
 * What each moment's line of a run's log says its comparison found.
 */
const comparedMoments = (log: string) => {
  return pipe(
    String.split(log, '\n'),
    Array.map((line) => {
      return decodeFindingsLine(line);
    }),
    Array.getSomes,
    Array.map((parts) => {
      return {
        apart: Tuple.get(parts, 10),
        grazing: Tuple.get(parts, 8),
        moment: Tuple.get(parts, 2),
        rays: Tuple.get(parts, 4),
        same: Tuple.get(parts, 6),
      };
    }),
  );
};

/**
 * Why a log with another number of comparisons than the run has moments says nothing of the run, for a message.
 */
const miscounted = (compared: number, asked: number) => {
  if (compared < asked) {
    return `The run compared ${compared} of its ${asked} moments: its log holds no line ("The lights' reaches at …") for the rest. The game ended early, or an answer never came back from the graphics card. Run it again.`;
  }

  return `The run compared ${compared} moments where it asks for ${asked}: its log holds more lines ("The lights' reaches at …") than the run has moments. Run it again.`;
};

/**
 * What a run's log says its comparisons found. Fails with `ReachesIncomplete` where the log does not hold one line for
 * each moment of the run, and with `ReachesUncompared` where they compared no ray at all, which would read as
 * agreement.
 */
export const requireReachReport = (log: string): Result.Result<ReachReport, ReachesIncomplete | ReachesUncompared> => {
  const moments = comparedMoments(log);
  const asked = VIEWS.length * ROUNDS;

  if (moments.length !== asked) {
    return Result.fail(
      ReachesIncomplete.make({
        message: miscounted(moments.length, asked),
      }),
    );
  }

  const rays = Number.sumAll(
    Array.map(moments, (found) => {
      return found.rays;
    }),
  );

  if (rays === 0) {
    return Result.fail(
      ReachesUncompared.make({
        message: `The run compared none of the lights' rays: its log holds ${counted(moments.length, 'comparison')} ("The lights' reaches at …") and no ray in any. No light asks for rays.`,
      }),
    );
  }

  return Result.succeed({
    moments,
    rays,
  });
};
