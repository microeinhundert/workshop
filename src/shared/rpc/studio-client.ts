import { type Cause, Effect, Layer, Predicate, Schema, Stream } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { AsyncResult, Atom, AtomRegistry, AtomRpc, Hydration } from 'effect/reactivity';
import { RpcClient, RpcClientError, RpcSerialization } from 'effect/rpc';

import { GalleryPageSchema } from '@/features/generations/model/gallery-views';
import { GroupStateSchema } from '@/features/generations/model/group-views';
import { ResultInfoSchema } from '@/features/results/model/result-views';
import { StudioFailureSchema } from '@/shared/model/errors';
import type { GenerationAddressSchema } from '@/shared/model/identity';
import { STUDIO_RPC_PATH, StudioRpcs } from '@/shared/rpc/studio-rpcs';

/**
 * The generation or group a query addresses.
 */
type GenerationAddress = typeof GenerationAddressSchema.Type;

/**
 * Where a seeded query's result is dehydrated into the page, and the codec of that result.
 */
interface QuerySeed<Result extends ResultCodec> {
  readonly key: string;
  readonly schema: Result;
}

/**
 * A codec of a query result that needs no services.
 */
type ResultCodec = Schema.ConstraintCodec<unknown, unknown>;

/**
 * Every failure a Studio call can end with: a Studio failure the Worker answered, or a failed request.
 */
const CallFailureSchema = Schema.Union([StudioFailureSchema, RpcClientError.RpcClientError]);

/**
 * A failure a Studio call ended with.
 */
export type CallFailure = typeof CallFailureSchema.Type;

/**
 * A failure a streamed Studio call ended with, including a stream that ended before its first value.
 */
export type StreamFailure = CallFailure | Cause.NoSuchElementError;

/**
 * Reactivity keys of the queries that show saved generations; every deletion invalidates them.
 */
export const GENERATION_KEYS = ['generations'];

/**
 * The message a page shows when a call failed: the Studio failure's own message, or a hint to check the connection
 * when the request itself failed.
 */
export const callFailureMessage = (failure: StreamFailure) => {
  if (Predicate.isTagged(failure, 'RpcClientError')) {
    return 'Could not update Studio. Check your connection and try again.';
  }

  return failure.message;
};

/**
 * The client of the Studio RPCs as the pages use it: over HTTP to the Worker's RPC endpoint on this origin, with
 * NDJSON framing so streamed results arrive as they are produced.
 */
export class StudioClient extends AtomRpc.Service<StudioClient>()('StudioClient', {
  group: StudioRpcs,
  protocol: RpcClient.layerProtocolHttp({ url: STUDIO_RPC_PATH }).pipe(Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])),
}) {}

/**
 * The codec of a query's result in the page: its success, or a call failure.
 */
const queryResultSchema = <Success extends Schema.Top>(success: Success) => {
  return AsyncResult.Schema({ error: CallFailureSchema, success });
};

/**
 * Marks a query as seeded by the server: it is dehydrated into the page under its key and, once hydrated, starts
 * from that result instead of calling the Worker again.
 */
const seeded = <Result extends ResultCodec>(query: Atom.Atom<Result['Type']>, seed: QuerySeed<Result>) => {
  return Atom.serializable(query, { ...seed, skipInitialRun: true });
};

/**
 * Dehydrates the result the server loaded for a seeded query, so the page carries it to the browser.
 */
const dehydrate = <Result extends ResultCodec>(seed: QuerySeed<Result>, loaded: Result['Type']) => {
  const registry = AtomRegistry.make();
  const result = Atom.make<Result['Type']>(loaded).pipe(Atom.serializable(seed));
  registry.get(result);
  const state = Hydration.dehydrate(registry);
  registry.dispose();

  return state;
};

/**
 * Where the gallery page that starts at a cursor is seeded; the newest page has the empty cursor.
 */
const generationsSeed = (cursor: string) => {
  return { key: `ListGenerations/${cursor}`, schema: queryResultSchema(GalleryPageSchema) };
};

/**
 * The call payload of the gallery page that starts at a cursor.
 */
const generationsPayload = (cursor: string) => {
  if (cursor === '') {
    return {};
  }

  return { cursor };
};

/**
 * The gallery page that starts at a cursor; deletions refresh it.
 */
export const generationsQuery = Atom.family((cursor: string) => {
  const query = StudioClient.query('ListGenerations', generationsPayload(cursor), { reactivityKeys: GENERATION_KEYS });

  return seeded(query, generationsSeed(cursor));
});

/**
 * Dehydrates the gallery page the server loaded at a cursor.
 */
export const dehydrateGenerations = (cursor: string, page: typeof GalleryPageSchema.Type) => {
  return dehydrate(generationsSeed(cursor), AsyncResult.success(page));
};

/**
 * Where a group's saved state is seeded.
 */
const groupSeed = (address: GenerationAddress) => {
  return { key: `GroupStatus/${address.draft_id}/${address.request_id}`, schema: queryResultSchema(GroupStateSchema) };
};

/**
 * A group's saved state; deletions refresh it.
 */
export const groupStatusQuery = Atom.family((address: GenerationAddress) => {
  const query = StudioClient.query('GroupStatus', address, { reactivityKeys: GENERATION_KEYS });

  return seeded(query, groupSeed(address));
});

/**
 * Dehydrates the group state the server loaded.
 */
export const dehydrateGroup = (address: GenerationAddress, group: typeof GroupStateSchema.Type) => {
  return dehydrate(groupSeed(address), AsyncResult.success(group));
};

/**
 * The live progress of a group while its members generate: the latest state of each poll the Worker streams until
 * the group settles. Deletions and refreshes restart it from a fresh poll.
 */
export const groupProgressQuery = Atom.family((address: GenerationAddress) => {
  const progress = Stream.unwrap(
    Effect.gen(function* () {
      const client = yield* StudioClient;

      return client('GroupProgress', address);
    }),
  );

  return StudioClient.runtime.atom(progress).pipe(Atom.withReactivity(GENERATION_KEYS));
});

/**
 * Where a finished generation's details are seeded.
 */
const resultSeed = (address: GenerationAddress) => {
  return { key: `ResultInfo/${address.draft_id}/${address.request_id}`, schema: queryResultSchema(ResultInfoSchema) };
};

/**
 * The details of one finished generation.
 */
export const resultInfoQuery = Atom.family((address: GenerationAddress) => {
  return seeded(StudioClient.query('ResultInfo', address), resultSeed(address));
});

/**
 * Dehydrates the generation details the server loaded.
 */
export const dehydrateResultInfo = (address: GenerationAddress, info: typeof ResultInfoSchema.Type) => {
  return dehydrate(resultSeed(address), AsyncResult.success(info));
};
