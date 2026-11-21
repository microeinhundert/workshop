import { Effect, MutableRef } from 'effect';
import { rpcClients } from 'flux-person-compose-studio/tests/helpers/rpc-client.ts';
import { TEST_KEY } from 'flux-person-compose-studio/tests/helpers/studio-network.ts';
import { toolCalls } from 'flux-person-compose-studio/tests/helpers/tool-calls.ts';
import { scenarios } from 'flux-person-compose-studio/tests/helpers/tool-scenarios.ts';
import { createSend } from 'flux-person-compose-studio/tests/helpers/worker-requests.ts';

import { selectBflBehaviour } from '#src/seeding/bfl-behaviour-selection.ts';
import type { SeedTarget } from '#src/seeding/seed-environment.ts';
import { siteHandler } from '#src/seeding/site-handler.ts';

/**
 * Saves the fixture's BFL key for the local user, as the connection page does.
 */
const createConnect = (rpc: ReturnType<typeof rpcClients>) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* rpc();

      return yield* client.Connect({ key: TEST_KEY });
    }),
  ).pipe(Effect.orDie, Effect.asVoid);
};

/**
 * The Site's own scenario builders and tool calls, pointed at the running dev server: every state they build is
 * written by the app itself, as the local user. How BFL answers is the stand-in's to decide, through
 * `selectBflBehaviour`, so the fixture's own provider switch is always "ready".
 */
export const seededStudio = ({ siteOrigin, standInOrigin }: SeedTarget) => {
  const handler = siteHandler(siteOrigin);
  const tools = toolCalls(createSend(handler));
  const connect = createConnect(rpcClients(handler));
  const state = { ready: MutableRef.make(true), result: new Uint8Array() };

  return { ...tools, ...scenarios({ connect, state, tool: tools.tool }), connect, selectBflBehaviour: selectBflBehaviour(standInOrigin) };
};

/**
 * The Site's scenario builders and tool calls against the running dev server.
 */
export type SeededStudio = ReturnType<typeof seededStudio>;
