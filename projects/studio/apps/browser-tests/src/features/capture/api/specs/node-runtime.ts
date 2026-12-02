import { NodeServices } from '@effect/platform-node';
import { type GzipCompressor, platformGzip } from '@microeinhundert/effect-kit';
import { type Effect, Layer, ManagedRuntime, Path } from 'effect';

/**
 * Node's services and the platform's gzip, which measures the scripts and stylesheets a page loads, built once for the
 * worker and disposed when it ends (by the `runtime` fixture of `capture-test.ts`).
 */
export const RUNTIME = ManagedRuntime.make(Layer.merge(NodeServices.layer, platformGzip));

/**
 * Node's path functions, read once from the runtime.
 */
export const nodePath = RUNTIME.runSync(Path.Path);

/**
 * Runs an Effect of the capture with Node's services and the platform's gzip.
 */
export const run = <Success, Failure>(effect: Effect.Effect<Success, Failure, GzipCompressor | NodeServices.NodeServices>) => {
  return RUNTIME.runPromise(effect);
};
