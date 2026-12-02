import { Array, MutableRef } from 'effect';

/**
 * A Worker's execution context that records the promises it is asked to keep the Worker alive for.
 */
export interface RecordingExecutionContext {
  readonly kept: MutableRef.MutableRef<readonly Promise<unknown>[]>;
  readonly waitUntil: (promise: Promise<unknown>) => void;
}

/**
 * An execution context a test can inspect.
 */
export const recordingExecutionContext = (): RecordingExecutionContext => {
  const kept = MutableRef.make<readonly Promise<unknown>[]>([]);

  return {
    kept,
    waitUntil: (promise) => {
      MutableRef.update(kept, Array.append(promise));
    },
  };
};
