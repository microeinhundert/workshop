import { Context, type Effect, type Option, Schema } from 'effect';

import type { SnapshotDetail } from '#src/shared/model/snapshot-detail.ts';
import type { SnapshotNotFoundError, SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotId, SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * Where a provider's results continue: the provider's own continuation parameters, passed back as it gave them.
 */
export const ProviderContinuationSchema = Schema.Record(Schema.String, Schema.String);

/**
 * Where a provider's results continue, as {@link ProviderContinuationSchema} decodes it.
 */
export type ProviderContinuation = typeof ProviderContinuationSchema.Type;

/**
 * One search a provider answers: the words to search for (a place's name and `nearcoord:` term included), and where its
 * results continue, or none for the first page.
 */
export interface ProviderSearch {
  readonly continuation: Option.Option<ProviderContinuation>;
  readonly query: string;
}

/**
 * One page of a provider's results: every photograph it returned, normalized to snapshots before any filter, and
 * where its results continue, or none once they end.
 */
export interface ProviderPage {
  readonly candidates: readonly Snapshot[];
  readonly continuation: Option.Option<ProviderContinuation>;
  /**
   * How many files the provider reported that could not become snapshots (no usable size, not an image, no allowed
   * preview); a provider with none may leave it out.
   */
  readonly unreadable?: number;
}

/**
 * A photograph provider the finder searches: its name, one bounded page of results per search, and the detail of one
 * photograph by its snapshot id, which fails not found when the provider holds none under it.
 */
export interface SnapshotProviderPort {
  readonly detail: (id: SnapshotId) => Effect.Effect<SnapshotDetail, SnapshotNotFoundError | SnapshotProviderError>;
  readonly name: SnapshotProviderName;
  readonly search: (search: ProviderSearch) => Effect.Effect<ProviderPage, SnapshotProviderError>;
}

/**
 * The providers the finder searches, in the order their results lead.
 */
export interface SnapshotProvidersPort {
  readonly providers: readonly SnapshotProviderPort[];
}

/**
 * The providers the finder searches, each implemented by an adapter (`CommonsProvider`, `OpenverseProvider`).
 */
export class SnapshotProviders extends Context.Service<SnapshotProviders, SnapshotProvidersPort>()('@microeinhundert/studio-image-search/shared/model/snapshot-provider/SnapshotProviders') {}
