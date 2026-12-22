import type { UnrealView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Duration, Number, pipe, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

import { ReachesIncomplete, ReachesUncompared } from '#src/features/comparison/model/comparison-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The Views a comparison is made from in turn: the rays are traced from each camera's own origin, and what the renderer
 * drops from its scene depends on the camera, so one View could hide a fault another shows.
 */
const VIEWS: readonly [typeof UnrealView.Encoded, ...(typeof UnrealView.Encoded)[]] = ['Floor', 'Crane', 'Hall'];

/**
 * The moment of the show the comparison starts at, seconds: the lasers are lit and the heads move from here on.
 */
export const REACHES_START = 4;

/**
 * How far apart in the show the moments lie, seconds: no whole number of beats, so that they fall on other parts of
 * the sweeps, waves and chases each time.
 */
const MOMENT_SPACING = 1.5;

/**
 * How many moments are compared: together they reach over the show's sheets, fans, waves, chases and tunnels to its
 * 48th second.
 */
const MOMENT_COUNT = 30;

/**
 * How long each comparison has: a few frames for the View to stand and for the answer to come back.
 */
const COMPARISON = Duration.seconds(1.5);

/**
 * The moments of the show a run compares, each from the next View in turn. The show is held at each, so every run asks
 * for the same rays and every light, head and truss stands still while both sides look at it.
 */
const MOMENTS = Array.makeBy(MOMENT_COUNT, (index) => {
  return {
    seconds: REACHES_START + index * MOMENT_SPACING,
    view: VIEWS[index % VIEWS.length] ?? VIEWS[0],
  };
});

/**
 * The moments a run compares, as the stage names each in its line.
 */
const REACH_MOMENTS: readonly string[] = Array.map(MOMENTS, ({ seconds, view }) => {
  return `${view}, ${seconds.toFixed(2)} s`;
});

/**
 * The console command that compares the reaches at each moment, and quits after the last.
 */
export const REACH_COMMANDS: readonly string[] = [
  `Perihelion.Alternate ${Duration.toSeconds(COMPARISON)} 1 ${Array.join(
    Array.map(MOMENTS, ({ seconds, view }) => {
      return `Perihelion.LightReach.Compare ${view} ${seconds}`;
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
 * Why a log that does not hold each moment of the run once says nothing of the run, for a message.
 */
const miscounted = (compared: readonly string[]) => {
  const missing = Array.difference(REACH_MOMENTS, compared);
  const said = `The run compared ${compared.length} moments where it asks for ${REACH_MOMENTS.length}, not once each: its log holds`;

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return `${said} no line ("The lights' reaches at …") for ${Array.join(missing, '; ')}. The game ended early, or an answer never came back from the graphics card. Run it again.`;
  }

  const repeated = Array.dedupe(
    Array.filter(compared, (moment, index) => {
      return compared.indexOf(moment) !== index;
    }),
  );

  return `${said} more than one line ("The lights' reaches at …") for ${Array.join(repeated, '; ')}. Run it again.`;
};

/**
 * What a run's log says its comparisons found. Fails with `ReachesIncomplete` where the log does not hold each moment
 * of the run once, and with `ReachesUncompared` where they compared no ray at all, which would read as agreement.
 */
export const requireReachReport = (log: string): Result.Result<ReachReport, ReachesIncomplete | ReachesUncompared> => {
  const moments = comparedMoments(log);

  const compared = Array.map(moments, ({ moment }) => {
    return moment;
  });

  if (compared.length !== REACH_MOMENTS.length || Array.isReadonlyArrayNonEmpty(Array.difference(REACH_MOMENTS, compared))) {
    return Result.fail(
      ReachesIncomplete.make({
        message: miscounted(compared),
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
