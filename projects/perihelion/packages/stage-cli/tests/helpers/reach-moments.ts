import { Array } from 'effect';

/**
 * The 30 moments `compare reaches` compares, as the stage names each in its log: 1.5 s apart from the show's 4th
 * second on, from the Floor, the Crane and the Hall in turn.
 */
export const REACH_MOMENTS: readonly string[] = Array.flatMap(Array.range(0, 9), (round) => {
  return [`Floor, ${(4 + 4.5 * round).toFixed(2)} s`, `Crane, ${(5.5 + 4.5 * round).toFixed(2)} s`, `Hall, ${(7 + 4.5 * round).toFixed(2)} s`];
});
