import { Function, Option, Schema } from 'effect';
import { AsyncResult, Atom, AtomRegistry, Hydration } from 'effect/reactivity';
import type { Rpc } from 'effect/rpc';

import { type CallFailure, CallFailureSchema } from '#src/shared/model/call-failure.ts';
import type { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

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
 * The codec of a query's result in the page: its success, or a call failure.
 */
const queryResultSchema = <Success extends Schema.Top>(success: Success) => {
  return AsyncResult.Schema({
    error: CallFailureSchema,
    success,
  });
};

/**
 * Marks a query as seeded by the server: it is dehydrated into the page under its key and, once hydrated, starts
 * from that result instead of calling the Worker again.
 */
const seeded = <Result extends ResultCodec>(query: Atom.Atom<Result['Type']>, seed: QuerySeed<Result>) => {
  return Atom.serializable(query, {
    ...seed,
    skipInitialRun: true,
  });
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
export const pageQuery = <Tag extends string, Payload extends PayloadCodec, Success extends SuccessCodec>(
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
    return {
      key: keyOf(payload),
      schema: queryResultSchema(rpc.successSchema),
    };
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
