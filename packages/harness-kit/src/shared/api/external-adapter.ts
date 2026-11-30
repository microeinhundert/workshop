import { Effect, Option, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { callExternal } from '#src/shared/api/external-call.ts';
import { listedCall } from '#src/shared/lib/operation-fallback.ts';
import type { ExternalExecutable, Operation, OperationName } from '#src/shared/model/protocol-message.ts';

/**
 * The input of `capabilities`: an empty object.
 */
type NoInput = { readonly [Key in string]: never };

/**
 * What an adapter's `capabilities` say of the operations it supports.
 */
interface ListedOperations {
  readonly operations: readonly OperationName[];
}

/**
 * The given effect, run until it succeeds once and then answered with that success: a failure (a timeout, a missing
 * CLI) is not remembered, so the next run tries again.
 */
const rememberingSuccess = <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.map(Ref.make(Option.none<Success>()), (answered) => {
    return Effect.flatMap(Ref.get(answered), (remembered) => {
      return Option.match(remembered, {
        onNone: () => {
          return effect.pipe(
            Effect.tap((fresh) => {
              return Ref.set(answered, Option.some(fresh));
            }),
          );
        },
        onSome: Effect.succeed,
      });
    });
  });
};

/**
 * The calls of an adapter an executable answers, on the process spawner they were made with:
 *
 * - `capabilities`: its `capabilities`, asked until it answers once and then remembered.
 * - `call`: a call of an operation, whatever the capabilities say, for an operation with a fallback.
 * - `listed`: a call of an operation that runs only when the capabilities list it, and fails with
 *   `ExternalUnsupported` otherwise.
 */
export const externalAdapterCalls = Effect.fn('externalAdapterCalls')(function* <Capabilities extends ListedOperations, CapabilitiesEncoded, InputEncoded>(
  external: ExternalExecutable,
  capabilitiesOperation: Operation<NoInput, InputEncoded, Capabilities, CapabilitiesEncoded>,
) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  /**
   * A call of the operation on the spawner the calls were made with.
   */
  const call = <Input, Encoded, Output, OutputEncoded>(operation: Operation<Input, Encoded, Output, OutputEncoded>) => {
    return (input: Input) => {
      return callExternal(external, operation, input).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner));
    };
  };

  const capabilities = yield* rememberingSuccess(call(capabilitiesOperation)({}));

  return {
    call,
    capabilities,
    listed: <Input, Encoded, Output, OutputEncoded>(operation: Operation<Input, Encoded, Output, OutputEncoded>) => {
      return (input: Input) => {
        return listedCall(capabilities, {
          call: call(operation)(input),
          executable: external.executable,
          operation: operation.name,
        });
      };
    },
  };
});
