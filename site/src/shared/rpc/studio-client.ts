import { type Cause, Function, Layer, Option, Predicate, Schema, Stream } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { AsyncResult, Atom, AtomRegistry, AtomRpc, Hydration } from 'effect/reactivity';
import { type Rpc, RpcClient, RpcClientError, RpcSerialization } from 'effect/rpc';

import { StudioFailureSchema } from '@/shared/model/errors';
import type { GenerationAddressSchema } from '@/shared/model/identity';
import { GroupStatus, ListGenerations, ResultInfo, STUDIO_RPC_PATH, StudioRpcs } from '@/shared/rpc/studio-rpcs';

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
 * A codec of an RPC payload that encodes without services.
 */
type PayloadCodec = Schema.ConstraintEncoder<unknown> & Schema.Top;

/**
 * A codec of an RPC success that needs no services.
 */
type SuccessCodec = ResultCodec & Schema.Top;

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
 * Declares a page query the server seeds, once, from its RPC: the query atom of each payload, and the seed of the
 * result the server loaded for a payload. Both live under the key of the RPC and its encoded payload, and the seed
 * is encoded with the RPC's success schema.
 */
const pageQuery = <Tag extends string, Payload extends PayloadCodec, Success extends SuccessCodec>(
  rpc: Rpc.Rpc<Tag, Payload, Success, typeof StudioFailureSchema>,
  query: (payload: Payload['Type']) => Atom.Atom<AsyncResult.AsyncResult<Success['Type'], CallFailure>>,
) => {
  const encodePayload = Schema.encodeOption(Schema.fromJsonString(rpc.payloadSchema));

  /**
   * The key of a payload's result: the RPC and its payload as JSON text, in the payload schema's field order. A
   * payload its own schema cannot encode is never sent, so its key only needs to name the RPC.
   */
  const keyOf = (payload: Payload['Type']) => {
    return Option.match(encodePayload(payload), {
      onNone: Function.constant(rpc._tag),
      onSome: (json) => {
        return `${rpc._tag}/${json}`;
      },
    });
  };

  /**
   * Where the result for a payload is seeded.
   */
  const seedOf = (payload: Payload['Type']) => {
    return { key: keyOf(payload), schema: queryResultSchema(rpc.successSchema) };
  };

  return {
    atom: Atom.family((payload: Payload['Type']) => {
      return seeded(query(payload), seedOf(payload));
    }),
    seed: (payload: Payload['Type'], loaded: Success['Type']) => {
      return dehydrate(seedOf(payload), AsyncResult.success(loaded));
    },
  };
};

/**
 * A page query the server seeds: the seed of the result loaded for a payload, which the page carries as its
 * `hydration` prop.
 */
export interface PageQuery<Payload, Success> {
  readonly seed: (payload: Payload, loaded: Success) => readonly Hydration.DehydratedAtom[];
}

/**
 * Where the gallery starts: after the cursor it names, or at the newest generation when it names none.
 */
export type GalleryPosition = Rpc.Payload<typeof ListGenerations>;

/**
 * The gallery position a requested cursor names; no cursor is the newest page.
 */
export const galleryPosition = (cursor: Option.Option<string>): GalleryPosition => {
  return Option.match(cursor, {
    onNone: Function.constant({}),
    onSome: (start) => {
      return { cursor: start };
    },
  });
};

/**
 * The gallery page at a position; deletions refresh it.
 */
export const galleryQuery = pageQuery(ListGenerations, (position) => {
  return StudioClient.query(ListGenerations._tag, position, { reactivityKeys: GENERATION_KEYS });
});

/**
 * A group's saved state; deletions refresh it.
 */
export const groupStatusQuery = pageQuery(GroupStatus, (address) => {
  return StudioClient.query(GroupStatus._tag, address, { reactivityKeys: GENERATION_KEYS });
});

/**
 * The details of one finished generation.
 */
export const resultInfoQuery = pageQuery(ResultInfo, (address) => {
  return StudioClient.query(ResultInfo._tag, address);
});

/**
 * The live progress of a group while its members generate: the latest state of each poll the Worker streams until
 * the group settles. Deletions and refreshes restart it from a fresh poll.
 */
export const groupProgressQuery = Atom.family((address: GenerationAddress) => {
  const progress = Stream.unwrap(
    StudioClient.useSync((client) => {
      return client('GroupProgress', address);
    }),
  );

  return StudioClient.runtime.atom(progress).pipe(Atom.withReactivity(GENERATION_KEYS));
});
