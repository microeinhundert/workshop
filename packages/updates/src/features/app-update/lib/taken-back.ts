import { Array, Effect, Option, Ref } from 'effect';

import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { listAccepter } from '#src/features/install/lib/accepted-lists.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';

/**
 * Drops a kept Version that a list no longer names, with a line in the log: its owner has taken it back. A list that
 * has another archive under its number names another Version.
 */
export const unlessTakenBack = Effect.fnUntraced(function* (kept: Option.Option<MacAppVersion>, listed: readonly MacAppVersion[]) {
  const named = Option.filter(kept, ({ sha256, version }) => {
    return Array.some(listed, (other) => {
      return other.version === version && other.sha256 === sha256;
    });
  });

  if (Option.isSome(kept) && Option.isNone(named)) {
    yield* Effect.logInfo('kept_version_taken_back').pipe(
      Effect.annotateLogs({
        version: kept.value.version,
      }),
    );
  }

  return named;
});

/**
 * The Versions a source lists right now, none where it does not answer in a moment or with a list to trust: whoever
 * starts an app waits for this.
 */
export const listedNow = Effect.fn('listedNow')(function* (product: AppUpdateSettings['product'], source: VersionSource) {
  const { asking } = yield* HandOverMeans;
  const highest = yield* Ref.make(0);

  return yield* listAccepter(product)(highest, source).pipe(Effect.timeout(asking), Effect.option);
});
