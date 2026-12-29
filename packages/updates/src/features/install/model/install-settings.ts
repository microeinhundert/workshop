import type { Effect, Option, Predicate } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What a Version is fetched for: to have one at all, which a person waits
 * for, or to take the place of an installed one, which nobody does.
 */
export type FetchPurpose = 'install' | 'update';

/**
 * What an installation is told by the app that owns it.
 */
export interface InstallSettings<Listed extends Version> {
  /**
   * Runs the fetching of a Version up to the unpacked one, as a trace of the app's own does. It is run as it is where
   * the app has none. An installation begins with the asking for the list, and an update only once a newer Version is
   * found: nothing runs around a look that finds none or does not reach the source.
   */
  readonly aroundFetch?: <Success, Failure, Requirements>(fetch: Effect.Effect<Success, Failure, Requirements>, purpose: FetchPurpose) => Effect.Effect<Success, Failure, Requirements>;
  /**
   * The folder the product's Versions are kept in, which is this installation's alone.
   */
  readonly folder: string;
  /**
   * Whether the app can use a Version on this machine: what it needs of the platform and of the product's own fields.
   */
  readonly isFitting: Predicate.Predicate<Listed>;
  /**
   * Hears of each failure, for the app's log: one of an installation before the state shows it, since a state carries
   * no cause out of the process, and one of an update, which no state shows.
   */
  readonly onFailed: (failure: InstallFailure, purpose: FetchPurpose) => Effect.Effect<void>;
  /**
   * Hears of each Version that was refused because it did not start,
   * once, for the app's log. The next start waits for it, so it is short.
   */
  readonly onRefused: (version: VersionNumber) => Effect.Effect<void>;
  readonly product: Product<Listed>;
  /**
   * The name of the file that says which Version an installed one is. A Version whose
   * record has another name is not found, so an app keeps the name it began with.
   */
  readonly recordFile: string;
  /**
   * Where Versions are downloaded from, none where the app was built without a source.
   */
  readonly source: Option.Option<VersionSource>;
}
