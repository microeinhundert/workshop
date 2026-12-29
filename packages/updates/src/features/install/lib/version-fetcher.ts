import { Effect, MutableRef } from 'effect';

import { type OnArrived, prepareArchive, receiveArchive, verifyArchive } from '#src/features/install/api/arriving-archive.ts';
import { installArchive, makeWay, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { clearDownloads } from '#src/features/install/api/library-clearing.ts';
import { archiveFrom } from '#src/features/install/api/listed-versions.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * How many steps a whole download is reported in at most, beside its beginning: enough
 * for a bar that moves smoothly, and few whatever the size of the network's pieces.
 */
const REPORTED_STEPS = 1000;

/**
 * Whoever follows the fetching of a Version.
 */
export interface FetchFollower {
  /**
   * Hears how many bytes of the archive are here, once as the download begins and each time it has grown by a step.
   */
  readonly onArrived: OnArrived;
  /**
   * Hears that the archive is here, and is checked and unpacked from now on.
   */
  readonly onUnpacking: Effect.Effect<void>;
}

/**
 * Reports a download each time it has grown by a step, and at its end.
 */
const stepwise = ({ size }: Version, arrived: number, onArrived: OnArrived): OnArrived => {
  const step = size / REPORTED_STEPS;
  const reported = MutableRef.make(arrived);

  return (received) => {
    if (received < size && received - MutableRef.get(reported) < step) {
      return Effect.void;
    }

    MutableRef.set(reported, received);

    return onArrived(received);
  };
};

/**
 * Downloads what is not here yet of a Version's archive.
 */
const download = Effect.fnUntraced(function* (source: VersionSource, version: Version, onArrived: OnArrived) {
  const arrived = yield* prepareArchive(version);

  if (arrived === version.size) {
    return;
  }

  const rest = yield* archiveFrom(source, version, arrived);

  yield* onArrived(rest.start);
  yield* receiveArchive(version, rest, stepwise(version, rest.start, onArrived));
}, Effect.scoped);

/**
 * Makes what downloads a listed Version from its source, checks it and installs it. Nothing of the download is left
 * once it is installed. Where it fails, what has arrived stays for the next attempt, whatever that is for.
 */
export const versionFetcher = <Listed extends Version>(stored: StoredProduct<Listed>) => {
  return Effect.fn('fetchVersion')(function* (source: VersionSource, version: Listed, { onArrived, onUnpacking }: FetchFollower) {
    yield* makeWay(version);
    yield* download(source, version, onArrived);
    yield* onUnpacking;
    yield* verifyArchive(version);
    const installed = yield* installArchive(stored, version);

    yield* clearDownloads();

    return installed;
  });
};
