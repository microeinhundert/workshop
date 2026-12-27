import { homedir, hostname, userInfo } from 'node:os';

import { Effect, Function } from 'effect';

import type { PrivateNames } from '#src/features/reports/model/private-names.ts';

/**
 * What says whose machine this is. A person without an account of their own, whom the system then refuses to name, has
 * no name to keep back.
 */
export const thisMachine: Effect.Effect<PrivateNames> = Effect.gen(function* () {
  const user = yield* Effect.try({
    catch: Function.constVoid,
    try: () => {
      return userInfo().username;
    },
  }).pipe(Effect.orElseSucceed(Function.constant('')));

  return {
    home: homedir(),
    machine: hostname(),
    user,
  };
});
