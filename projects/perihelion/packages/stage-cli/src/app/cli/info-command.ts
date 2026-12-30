// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Console, Effect } from 'effect';
import { Command } from 'effect/cli';

import { type ConnectionFlags, onStage, webSocketFlag } from '#src/app/cli/remote-connection.ts';

/**
 * Prints the routes Remote Control serves, one `<verb> <path>` a line.
 */
const info = Effect.fn('info')(function* ({ webSocket }: ConnectionFlags) {
  const answer = yield* onStage(webSocket, (stageRemote) => {
    return stageRemote.info;
  });

  yield* Effect.forEach(
    answer.routes,
    (route) => {
      return Console.log(`${route.verb} ${route.path}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `remote info`: prints the routes Remote Control serves.
 */
export const infoCommand = Command.make(
  'info',
  {
    webSocket: webSocketFlag,
  },
  info,
).pipe(Command.withDescription('Print the routes the running stage’s Remote Control serves'));
