import { type RpcClients, rpcClients } from '@microeinhundert/studio-site/tests/helpers/rpc-client.ts';
import { TEST_KEY } from '@microeinhundert/studio-site/tests/helpers/studio-network.ts';
import { type ToolCalls, toolCalls } from '@microeinhundert/studio-site/tests/helpers/tool-calls.ts';
import { type Scenarios, scenarios } from '@microeinhundert/studio-site/tests/helpers/tool-scenarios.ts';
import { createSend } from '@microeinhundert/studio-site/tests/helpers/worker-requests.ts';
import { Effect, MutableRef, Redacted, type Schema } from 'effect';

import { siteHandler } from '#src/features/seeding/api/site-handler.ts';
import { type SelectBflBehaviour, selectBflBehaviour } from '#src/features/seeding/lib/bfl-behaviour-selection.ts';
import type { SeedTarget } from '#src/features/seeding/model/seed-environment.ts';

/**
 * Saves the fixture's BFL key for the local user, as the connection page does.
 */
const createConnect = (rpc: RpcClients) => {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* rpc();

      return yield* client.Connect({
        key: Redacted.make(TEST_KEY),
      });
    }),
  ).pipe(Effect.orDie, Effect.asVoid);
};

/**
 * The Site's scenario builders and tool calls against the running dev server, its BFL key connection and the
 * stand-in's behaviour switch.
 */
export interface SeededStudio extends Scenarios, ToolCalls {
  readonly connect: Effect.Effect<void>;
  readonly selectBflBehaviour: SelectBflBehaviour;
}

/**
 * The Site's own scenario builders and tool calls, pointed at the running dev server: every state they build is
 * written by the app itself, as the local user. How BFL answers is the stand-in's to decide, through
 * `selectBflBehaviour`, so the fixture's own provider switch is always "ready".
 */
export const seededStudio = ({ siteOrigin, standInOrigin }: SeedTarget): SeededStudio => {
  const handler = siteHandler(siteOrigin);
  const tools = toolCalls(createSend(handler));
  const connect = createConnect(rpcClients(handler));

  const state = {
    pendingProgress: MutableRef.make<Schema.Json>(null),
    ready: MutableRef.make(true),
    result: new Uint8Array(),
  };

  return {
    ...tools,
    ...scenarios({
      connect,
      state,
      tool: tools.tool,
    }),
    connect,
    selectBflBehaviour: selectBflBehaviour(standInOrigin),
  };
};
