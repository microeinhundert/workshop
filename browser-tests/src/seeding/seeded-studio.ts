import { Effect, MutableRef } from 'effect';

import { siteHandler } from '#src/seeding/site-handler.ts';

import { rpcClients } from '../../../site/tests/helpers/rpc-client.ts';
import { TEST_KEY } from '../../../site/tests/helpers/studio-network.ts';
import { toolCalls } from '../../../site/tests/helpers/tool-calls.ts';
import { scenarios } from '../../../site/tests/helpers/tool-scenarios.ts';
import { createSend } from '../../../site/tests/helpers/worker-requests.ts';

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
 * written by the app itself, as the local user. The stand-in decides how BFL answers, so the fixture's provider
 * switch is always "ready".
 */
export const seededStudio = (siteOrigin: string) => {
  const handler = siteHandler(siteOrigin);
  const tools = toolCalls(createSend(handler));
  const connect = createConnect(rpcClients(handler));
  const state = { ready: MutableRef.make(true), result: new Uint8Array() };

  return { ...tools, ...scenarios({ connect, state, tool: tools.tool }), connect };
};

/**
 * The Site's scenario builders and tool calls against the running dev server.
 */
export type SeededStudio = ReturnType<typeof seededStudio>;
