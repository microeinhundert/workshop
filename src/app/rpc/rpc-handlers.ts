import { Context, Duration, Effect, Option, Stream } from 'effect';

import { type Operation, TOOL_OPERATIONS } from '@/app/mcp/tool-operations';
import { presentResultInfo } from '@/app/mcp/tool-presenter';
import { asUser, CompositionService, type Studio, type UserPorts } from '@/app/studio-service';
import { isGenerating } from '@/features/generations/model/group-display';
import type { GroupStateSchema } from '@/features/generations/model/group-views';
import { POLL_CHECK_INTERVAL } from '@/features/generations/model/polling-policy';
import { domain } from '@/shared/lib/effects';
import type { StudioFailure } from '@/shared/model/errors';
import { type Identifier, requireGenerationRef } from '@/shared/model/identity';
import { type GenerationAddressSchema, StudioRpcs } from '@/shared/rpc/studio-rpcs';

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

  return yield* asUser(
    caller.userId,
    Effect.gen(function* () {
      const studio = yield* CompositionService;

      return yield* run(studio);
    }),
  );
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
    return requireGenerationRef(address.draft_id, address.request_id);
  });
};

/**
 * The details of a finished generation its result page shows.
 */
const resultInfo = Effect.fnUntraced(function* (address: GenerationAddress) {
  const ref = yield* refOf(address);

  const preview = yield* asCaller((studio) => {
    return studio.preview(ref);
  });

  return yield* presentResultInfo(preview);
});

/**
 * One poll of a group's progress: the member cursor it starts from and how long to wait before it.
 */
interface ProgressPoll {
  readonly cursor: number;
  readonly delay: Duration.Duration;
}

/**
 * The poll that follows a group's state, one check interval later, while the group still reports active polling.
 */
const followingPoll = (group: typeof GroupStateSchema.Type) => {
  if (!isGenerating(group)) {
    return Option.none<ProgressPoll>();
  }

  return Option.some({ cursor: group.next_poll_cursor ?? 0, delay: POLL_CHECK_INTERVAL });
};

/**
 * Waits for a poll's turn, then polls the next slice of a group's members and plans the poll after it.
 */
const pollProgress = (address: GenerationAddress) => {
  return Effect.fnUntraced(function* (poll: ProgressPoll) {
    yield* Effect.sleep(poll.delay);
    const group = yield* answer(TOOL_OPERATIONS.compose_poll_bulk, { ...address, poll_cursor: poll.cursor });

    return [[group], followingPoll(group)] as const;
  });
};

/**
 * A group's progress while its members generate: one poll right away, then one per check interval until the
 * group settles. The stream lives only as long as the request that reads it.
 */
const groupProgress = (address: GenerationAddress) => {
  return Stream.paginate({ cursor: 0, delay: Duration.zero }, pollProgress(address));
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
