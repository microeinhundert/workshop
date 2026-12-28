import { Array, Number, Option, pipe, String } from 'effect';

/**
 * How loaded the machine was while a check ran: how many processes wanted a core, on average and at most.
 */
interface MachineLoad {
  readonly average: number;
  readonly most: number;
}

/**
 * The load of the last minute, in a line of `uptime`: `load averages: 3.10 2.80 2.70` on a Mac, and with commas on
 * Linux.
 */
const LOAD = /load averages?: (?<load>\d+(?:\.\d+)?)/u;

/**
 * The load the lines of `uptime` tell, none where they tell none.
 */
export const loadIn = (samples: string): Option.Option<MachineLoad> => {
  const loads = pipe(
    String.split(samples, '\n'),
    Array.map((line) => {
      return pipe(
        String.match(line, LOAD),
        Option.flatMapNullishOr(({ groups }) => {
          return groups?.load;
        }),
        Option.flatMap(Number.parse),
      );
    }),
    Array.getSomes,
  );

  if (!Array.isReadonlyArrayNonEmpty(loads)) {
    return Option.none();
  }

  return Option.some({
    average: Number.sumAll(loads) / loads.length,
    most: Array.max(loads, Number.Order),
  });
};
