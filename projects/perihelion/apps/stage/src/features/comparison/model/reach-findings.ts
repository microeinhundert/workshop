import type { UnrealView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Function, Number, pipe, Record, Result, Schema, SchemaTransformation, String, Tuple } from 'effect';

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
 * How far apart in the show the moments lie, seconds: no whole number of beats, so that they fall on other parts of
 * the sweeps, waves and chases each time.
 */
const MOMENT_SPACING = 1.5;

/**
 * How often each View is compared: in that many rounds the moments reach over the show's sheets, fans, waves, chases
 * and tunnels to its 48th second.
 */
const ROUNDS = 10;

/**
 * The moments of the show a run compares, each from the next View in turn. The show is held at each, so every run asks
 * for the same rays and every light, head and truss stands still while both sides look at it.
 */
const MOMENTS = Array.flatMap(Array.range(0, ROUNDS - 1), (round) => {
  return Array.map(VIEWS, (view, turn) => {
    return {
      seconds: REACHES_START + (round * VIEWS.length + turn) * MOMENT_SPACING,
      view,
    };
  });
});

/**
 * The moments a run compares, as the stage names each in its line.
 */
const REACH_MOMENTS: readonly string[] = Array.map(MOMENTS, ({ seconds, view }) => {
  return `${view}, ${seconds.toFixed(2)} s`;
});

/**
 * The console command that compares the reaches at each moment, each once the one before has its answer, and quits
 * after the last.
 */
export const REACH_COMMANDS: readonly string[] = [
  `Perihelion.LightReach.Compare ${Array.join(
    Array.map(MOMENTS, ({ seconds, view }) => {
      return `${view} ${seconds}`;
    }),
    ' ',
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
 * How a run's log differs from one line for each moment the run asked for. A moment may stand in two of the lists, on
 * purpose: whether it was asked for and whether it occurs more than once are different questions.
 */
interface Miscount {
  readonly missing: readonly string[];
  readonly repeated: readonly string[];
  readonly unasked: readonly string[];
}

/**
 * How the moments a log holds differ from the ones the run asked for.
 */
const miscountOf = (compared: readonly string[]): Miscount => {
  return {
    missing: Array.difference(REACH_MOMENTS, compared),
    repeated: Array.dedupe(
      Array.filter(compared, (moment, index) => {
        return compared.indexOf(moment) !== index;
      }),
    ),
    unasked: Array.dedupe(Array.difference(compared, REACH_MOMENTS)),
  };
};

/**
 * The sentence about some moments, where there are any to name.
 */
const clauseAbout = (moments: readonly string[], clause: (named: string) => string) => {
  return Array.match(moments, {
    onEmpty: Function.constant([]),
    onNonEmpty: (some) => {
      return [clause(Array.join(some, '; '))];
    },
  });
};

/**
 * Why a log that differs so says nothing of the run, for a message.
 */
const miscounted = (comparisons: number, { missing, repeated, unasked }: Miscount) => {
  const line = `line ("The lights' reaches at …")`;
  // With as many lines as moments or more, a missing one was logged under another name.
  const cause = comparisons < REACH_MOMENTS.length ? ' The game ended early, or an answer never came back from the graphics card.' : '';

  return Array.join(
    [
      `The run did not compare exactly its ${REACH_MOMENTS.length} moments, each once: its log holds ${counted(comparisons, 'comparison')}.`,
      ...clauseAbout(missing, (named) => {
        return `Its log holds no ${line} for ${named}.${cause}`;
      }),
      ...clauseAbout(unasked, (named) => {
        return `Its log holds a ${line} for ${named}, which the run did not ask for.`;
      }),
      ...clauseAbout(repeated, (named) => {
        return `Its log holds more than one ${line} for ${named}.`;
      }),
      'Run it again.',
    ],
    ' ',
  );
};

/**
 * What a run's log says its comparisons found. Fails with `ReachesIncomplete` where the log does not hold each moment
 * of the run once, or holds another, and with `ReachesUncompared` where they compared no ray at all, which would read
 * as agreement.
 */
export const requireReachReport = (log: string): Result.Result<ReachReport, ReachesIncomplete | ReachesUncompared> => {
  const moments = comparedMoments(log);

  const compared = Array.map(moments, ({ moment }) => {
    return moment;
  });

  const miscount = miscountOf(compared);

  if (Array.some(Record.values(miscount), Array.isReadonlyArrayNonEmpty)) {
    return Result.fail(
      ReachesIncomplete.make({
        message: miscounted(compared.length, miscount),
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
