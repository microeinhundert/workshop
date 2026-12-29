import { Array, Effect, Ref } from 'effect';

import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { listReader } from '#src/features/install/api/listed-versions.ts';
import { acceptedVersions } from '#src/features/install/lib/accepted-lists.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';

/**
 * Whether a list still names a kept Version, which its owner has taken back
 * otherwise. A list that has another archive under its number names another Version.
 */
export const isStillListed = ({ sha256, version }: MacAppVersion, listed: readonly MacAppVersion[]) => {
  return Array.some(listed, (other) => {
    return other.version === version && other.sha256 === sha256;
  });
};

/**
 * Says in the log that a kept Version goes, since its owner has taken it back.
 */
export const logTakenBack = ({ version }: MacAppVersion) => {
  return Effect.logInfo('kept_version_taken_back').pipe(
    Effect.annotateLogs({
      version,
    }),
  );
};

/**
 * The Versions a source lists right now, none where it does not answer in a moment or with a list to trust, which is a
 * line in the log: whoever starts an app waits for this. Only the asking has to be quick. A list that has arrived is
 * accepted and holds, however long the disk takes to keep its number.
 *
 * The looks that follow in the same opening do not get the number from here but from the disk. Where the disk keeps
 * none, they may take an older list than this one, as each opening may then.
 */
export const listedNow = Effect.fn('listedNow')(
  function* (product: AppUpdateSettings['product'], source: VersionSource) {
    const { asking } = yield* HandOverMeans;
    const readList = listReader(product);
    const highest = yield* Ref.make(0);
    const list = yield* Effect.timeout(Effect.scoped(readList(source)), asking);

    return yield* acceptedVersions(highest, list);
  },
  Effect.tapError(({ _tag }) => {
    return Effect.logInfo('kept_version_not_checked').pipe(
      Effect.annotateLogs({
        reason: _tag,
      }),
    );
  }),
  Effect.option,
);
