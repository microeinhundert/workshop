import { availableParallelism, totalmem } from 'node:os';

import { ByteSize, Context, Effect, Layer } from 'effect';

import type { HostResources } from '#src/shared/model/host-capacity.ts';

/**
 * What the machine the command line runs on has for work that runs side by side.
 */
export class HostCapacity extends Context.Service<HostCapacity, HostResources>()('@microeinhundert/perihelion-stage-cli/shared/api/host-capacity/HostCapacity') {
  /**
   * This machine's.
   */
  static readonly layer = Layer.effect(
    HostCapacity,
    Effect.sync(() => {
      return {
        memory: ByteSize.bytes(totalmem()),
        threads: availableParallelism(),
      };
    }),
  );
}
