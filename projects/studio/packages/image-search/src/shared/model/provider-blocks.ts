import { Context, type DateTime, type Effect, type Option } from 'effect';

import type { SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';

/**
 * Why a provider is not asked and until when: the message of the rate limit that blocked it, and the moment its
 * `Retry-After` wait ends.
 */
export interface ProviderBlock {
  readonly message: string;
  readonly until: DateTime.Utc;
}

/**
 * What the finder remembers between searches of the providers that asked it to slow down.
 */
export interface ProviderBlocksPort {
  /**
   * Remembers that a provider must not be asked until the block ends.
   */
  readonly block: (provider: SnapshotProviderName, block: ProviderBlock) => Effect.Effect<void>;
  /**
   * The block a provider is under, if the finder remembers one; it may have ended already.
   */
  readonly blockOf: (provider: SnapshotProviderName) => Effect.Effect<Option.Option<ProviderBlock>>;
}

/**
 * The blocks of the providers that were rate-limited: a search skips a provider until its block ends, and lists it as
 * rate-limited meanwhile.
 */
export class ProviderBlocks extends Context.Service<ProviderBlocks, ProviderBlocksPort>()('@microeinhundert/studio-image-search/shared/model/provider-blocks/ProviderBlocks') {}
