import { Effect, Layer, Record, Ref } from 'effect';

import { type ProviderBlock, ProviderBlocks } from '#src/shared/model/provider-blocks.ts';

/**
 * The blocks held in memory, in a `Ref` of the running isolate: they end with it, which is the worst a lost block costs
 * (one more request that a provider refuses again).
 */
export const memoryProviderBlocks = Effect.gen(function* () {
  const blocks = yield* Ref.make<{
    readonly [provider: string]: ProviderBlock;
  }>({});

  return ProviderBlocks.of({
    block: (provider, block) => {
      return Ref.update(blocks, Record.set(provider, block));
    },
    blockOf: (provider) => {
      return Effect.map(Ref.get(blocks), (held) => {
        return Record.get(held, provider);
      });
    },
  });
});

/**
 * The provider blocks of one running application, kept in memory.
 */
export const MemoryProviderBlocks = {
  layer: Layer.effect(ProviderBlocks, memoryProviderBlocks),
};
