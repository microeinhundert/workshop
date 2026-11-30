import { Context, type Effect, type Option, Schema } from 'effect';

import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';
import type { SnapshotProviderError } from '#src/shared/model/snapshot-failures.ts';
import type { SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';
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
 * One search a provider answers: the area to search in (a place's or a country's box) when the filters name one, the words
 * to search for, and where its results continue, or none for the first page. A provider that is given an area searches
 * it and need not search the words.
 */
export interface ProviderSearch {
  readonly area: Option.Option<GeoBox>;
  readonly continuation: Option.Option<ProviderContinuation>;
  readonly query: string;
}

/**
 * One page of a provider's results: every photograph it returned, normalized to snapshots before any filter, and
 * where its results continue, or none once they end. Files it reported that could not become snapshots (no usable
 * size, not an image, no allowed preview) are counted in `unreadable` (a provider with none may leave it out).
 */
export interface ProviderPage {
  readonly candidates: readonly Snapshot[];
  readonly continuation: Option.Option<ProviderContinuation>;
  readonly unreadable?: number;
}

/**
 * A photograph provider the finder searches: its name and one bounded page of results per search.
 */
export interface SnapshotProviderPort {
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
export class SnapshotProviders extends Context.Service<SnapshotProviders, SnapshotProvidersPort>()('@studio/image-search/shared/model/snapshot-provider/SnapshotProviders') {}
