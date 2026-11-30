import { Array, Effect, Function } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { callExternal } from '#src/shared/api/external-call.ts';
import { callFailureFields, type ExternalFailure, ExternalUnsupported } from '#src/shared/model/protocol-failures.ts';
import { CAPABILITIES_OPERATION, type ExternalExecutable, type Operation, type OperationName } from '#src/shared/model/protocol-message.ts';

/**
 * One call of an operation: the operation and its input.
 */
export interface OperationCall<Input, InputEncoded, Output, OutputEncoded> {
  readonly input: Input;
  readonly operation: Operation<Input, InputEncoded, Output, OutputEncoded>;
}

/**
 * What an adapter's `capabilities` say of the operations it supports.
 */
interface ListedOperations {
  readonly operations: readonly OperationName[];
}

/**
 * Runs a call of the named operation when the adapter's capabilities list it, else the given fallback; an adapter that
 * answers the call itself with `unsupported` gets the fallback too. Every other failure, of the capabilities too, stays
 * the call's.
 */
export const listedOrFallback = Effect.fn('listedOrFallback')(function* <Output, Requirements, FallbackFailure, FallbackRequirements, CapabilitiesRequirements>(
  capabilities: Effect.Effect<ListedOperations, ExternalFailure, CapabilitiesRequirements>,
  operation: OperationName,
  calls: {
    readonly call: Effect.Effect<Output, ExternalFailure, Requirements>;
    readonly fallback: Effect.Effect<Output, FallbackFailure, FallbackRequirements>;
  },
): Effect.fn.Return<Output, ExternalFailure | FallbackFailure, CapabilitiesRequirements | FallbackRequirements | Requirements> {
  const { call, fallback } = calls;
  const listed = yield* capabilities;

  if (!Array.contains(listed.operations, operation)) {
    return yield* fallback;
  }

  return yield* call.pipe(Effect.catchTag('ExternalUnsupported', Function.constant(fallback)));
});

/**
 * A call of an adapter's operation: the executable that answers it, the operation's name and the call itself.
 */
export interface AdapterOperationCall<Output, Requirements> {
  readonly call: Effect.Effect<Output, ExternalFailure, Requirements>;
  readonly executable: string;
  readonly operation: OperationName;
}

/**
 * Runs a call of an adapter's operation only when the adapter's capabilities list it: one they do not list fails with
 * `ExternalUnsupported` without running the executable.
 */
export const listedCall = <Output, Requirements, CapabilitiesRequirements>(capabilities: Effect.Effect<ListedOperations, ExternalFailure, CapabilitiesRequirements>, call: AdapterOperationCall<Output, Requirements>) => {
  return listedOrFallback(capabilities, call.operation, {
    call: call.call,
    fallback: Effect.fail(ExternalUnsupported.make(callFailureFields(call.executable, call.operation, 'unsupported: its capabilities do not list it'))),
  });
};

/**
 * Calls an operation the adapter may not support, or runs the given fallback instead: asks the adapter's
 * `capabilities` first and runs the fallback when they do not list the operation, or when the adapter answers the call
 * itself with `unsupported`. Every other failure, of `capabilities` too, stays the call's.
 */
export const callOrFallback = <Input, InputEncoded, Output, OutputEncoded, FallbackFailure, FallbackRequirements>(
  adapter: ExternalExecutable,
  call: OperationCall<Input, InputEncoded, Output, OutputEncoded>,
  fallback: Effect.Effect<Output, FallbackFailure, FallbackRequirements>,
): Effect.Effect<Output, ExternalFailure | FallbackFailure, ChildProcessSpawner.ChildProcessSpawner | FallbackRequirements> => {
  return listedOrFallback(callExternal(adapter, CAPABILITIES_OPERATION, {}), call.operation.name, {
    call: callExternal(adapter, call.operation, call.input),
    fallback,
  });
};
