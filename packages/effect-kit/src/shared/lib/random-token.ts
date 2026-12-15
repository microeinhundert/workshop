// @node-only: names files and folders of the machine, which only Node has.

import { Effect, Random, String } from 'effect';

/**
 * A token no other call has: random digits and letters, for the name of a file or folder made beside those of calls
 * that run at once.
 */
export const randomToken = Effect.gen(function* () {
  const high = yield* Random.nextInt;
  const low = yield* Random.nextInt;

  return String.concat(Math.abs(high).toString(36), Math.abs(low).toString(36));
});
