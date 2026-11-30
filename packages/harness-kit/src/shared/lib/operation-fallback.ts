import { Array, Effect, Function } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { callExternal } from '#src/shared/api/external-call.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';
import { CAPABILITIES_OPERATION, type ExternalExecutable, type Operation } from '#src/shared/model/protocol-message.ts';

/**
 * One call of an operation: the operation and its input.
 */
export interface OperationCall<Input, InputEncoded, Output, OutputEncoded> {
  readonly input: Input;
  readonly operation: Operation<Input, InputEncoded, Output, OutputEncoded>;
}

/**
 * Calls an operation the adapter may not support, or runs the given fallback instead: asks the adapter's
 * `capabilities` first and runs the fallback when they do not list the operation, or when the adapter answers the call
 * itself with `unsupported`. Every other failure, of `capabilities` too, stays the call's.
 */
export const callOrFallback = Effect.fn('callOrFallback')(function* <Input, InputEncoded, Output, OutputEncoded, FallbackFailure, FallbackRequirements>(
  adapter: ExternalExecutable,
  call: OperationCall<Input, InputEncoded, Output, OutputEncoded>,
  fallback: Effect.Effect<Output, FallbackFailure, FallbackRequirements>,
): Effect.fn.Return<Output, ExternalFailure | FallbackFailure, ChildProcessSpawner.ChildProcessSpawner | FallbackRequirements> {
  const { input, operation } = call;
  const capabilities = yield* callExternal(adapter, CAPABILITIES_OPERATION, {});

  if (!Array.contains(capabilities.operations, operation.name)) {
    return yield* fallback;
  }

  return yield* callExternal(adapter, operation, input).pipe(Effect.catchTag('ExternalUnsupported', Function.constant(fallback)));
});
