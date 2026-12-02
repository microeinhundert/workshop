import type { Effect } from 'effect';

import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';

/**
 * The messages of an operation, as an adapter's port reads its input and output from them.
 */
export interface OperationMessageTypes {
  readonly request: {
    readonly Type: {
      readonly input: unknown;
    };
  };
  readonly response: {
    readonly Type: {
      readonly output: unknown;
    };
  };
}

/**
 * A call of the given operation of an adapter's port (a tracker, a forge): its input to its output, failing as an
 * external call of the protocol does, so an in-process adapter and an executable fail alike and `not_found` stays
 * `ExternalNotFound`.
 */
export type AdapterCall<Definition extends OperationMessageTypes> = (input: Definition['request']['Type']['input']) => Effect.Effect<Definition['response']['Type']['output'], ExternalFailure>;
