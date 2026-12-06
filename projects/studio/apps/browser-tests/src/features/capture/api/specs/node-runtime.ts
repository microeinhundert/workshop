import { NodeServices } from '@effect/platform-node';
import { type Effect, Layer, ManagedRuntime, Path } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * Node's services and the digests that seal a recorded text to its screenshot, built once for the worker and disposed
 * when it ends (by the `runtime` fixture of `capture-test.ts`).
 */
export const RUNTIME = ManagedRuntime.make(Layer.merge(NodeServices.layer, Digest.layerWebCrypto));

/**
 * Node's path functions, read once from the runtime.
 */
export const nodePath = RUNTIME.runSync(Path.Path);

/**
 * Runs an Effect of the capture with Node's services and the digests.
 */
export const run = <Success, Failure>(effect: Effect.Effect<Success, Failure, Digest.Digest | NodeServices.NodeServices>) => {
  return RUNTIME.runPromise(effect);
};
