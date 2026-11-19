import { Context, Effect, Stream } from 'effect';

import { type Operation, TOOL_OPERATIONS } from '@/app/mcp/tool-operations';
import { presentGroup } from '@/app/mcp/tool-presenter';
import { asUser, CompositionService, streamAsUser, type Studio, type UserPorts } from '@/app/studio-service';
import { domain } from '@/shared/lib/effects';
import type { StudioFailure } from '@/shared/model/errors';
import { type GenerationAddressSchema, type Identifier, requireGenerationAddress } from '@/shared/model/identity';
import { StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * The generation or group an RPC addresses, as its payload carries it.
 */
type GenerationAddress = typeof GenerationAddressSchema.Type;

/**
 * Who calls the Studio RPCs: the signed-in user the Remix router authenticated, and the public origin of the
 * request that presented links are built on.
 */
export class RpcCaller extends Context.Service<RpcCaller, { readonly origin: string; readonly userId: Identifier }>()('flux-person-compose-studio/app/rpc/rpc-handlers/RpcCaller') {}

/**
 * Runs a use case on the Studio facade as the RPC caller.
 */
const asCaller = Effect.fnUntraced(function* <Value>(run: (studio: Studio) => Effect.Effect<Value, StudioFailure, UserPorts>) {
  const caller = yield* RpcCaller;

  return yield* asUser(caller.userId, CompositionService.use(run));
});

/**
 * Runs a tool's operation as the RPC caller and presents its result on the caller's origin, as the tool does.
 */
const answer = Effect.fnUntraced(function* <Input, Value, Presented>(operation: Operation<Input, Value, Presented>, input: Input) {
  const caller = yield* RpcCaller;
  const value = yield* asUser(caller.userId, operation.perform(input));

  return yield* operation.present(value, caller.origin);
});

/**
 * Validates the ids of the generation an RPC addresses.
 */
const refOf = (address: GenerationAddress) => {
  return domain(() => {
    return requireGenerationAddress(address);
  });
};

/**
 * The details of a finished generation its result page shows.
 */
const resultInfo = Effect.fnUntraced(function* (address: GenerationAddress) {
  const ref = yield* refOf(address);

  return yield* asCaller((studio) => {
    return studio.resultInfo(ref);
  });
});

/**
 * A group's progress while its members generate, as the generations module follows it, each state presented on the
 * caller's origin. The stream lives only as long as the request that reads it.
 */
const groupProgress = (address: GenerationAddress) => {
  return Stream.unwrap(
    Effect.gen(function* () {
      const ref = yield* refOf(address);
      const caller = yield* RpcCaller;

      const progress = CompositionService.useSync((studio) => {
        return studio.groupProgress(ref);
      });

      return streamAsUser(caller.userId, Stream.unwrap(progress)).pipe(
        Stream.map((group) => {
          return presentGroup(group, caller.origin);
        }),
      );
    }),
  );
};

/**
 * The Studio RPC handlers: each runs its use case as the signed-in caller and answers with the view the
 * matching page renders.
 */
export const studioRpcHandlers = StudioRpcs.toLayer({
  Connect: ({ key }) => {
    return asCaller((studio) => {
      return studio.connect(key);
    });
  },
  DeleteGeneration: (address) => {
    return answer(TOOL_OPERATIONS.compose_delete_generation, address);
  },
  DeleteGroup: (address) => {
    return answer(TOOL_OPERATIONS.compose_delete_bulk, address);
  },
  Disconnect: () => {
    return asCaller((studio) => {
      return studio.disconnect();
    });
  },
  GroupProgress: groupProgress,
  GroupStatus: (address) => {
    return answer(TOOL_OPERATIONS.compose_bulk_status, address);
  },
  ListGenerations: (input) => {
    return answer(TOOL_OPERATIONS.compose_generations, input);
  },
  ResultInfo: resultInfo,
});
