import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { SnapshotNotFoundError, type SnapshotProviderError } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { ProviderPage, ProviderSearch } from '@microeinhundert/studio-image-search/shared/model/snapshot-provider.ts';
import { type ScriptedOperation, scriptedOperation } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Option, type Scope } from 'effect';

import { readSnapshotFile } from '#src/features/snapshots/api/snapshot-file-read.ts';
import { fileNotDelivered } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import type { SnapshotBytes, SnapshotFile } from '#src/features/snapshots/model/snapshot-files.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * The snapshot provider's search as a test scripts it.
 */
export type ScriptedSnapshotSearch = ScriptedOperation<readonly [ProviderSearch], Effect.Effect<ProviderPage, SnapshotProviderError>>;

/**
 * A page that holds no candidates and ends the results.
 */
const EMPTY_PAGE: ProviderPage = {
  candidates: [],
  continuation: Option.none(),
};

/**
 * A scripted snapshot provider search: by default it answers every search with an empty last page; its calls record
 * the searches it got.
 */
export const scriptedSnapshotSearch = (): ScriptedSnapshotSearch => {
  return scriptedOperation<readonly [ProviderSearch], Effect.Effect<ProviderPage, SnapshotProviderError>>(() => {
    return Effect.succeed(EMPTY_PAGE);
  });
};

/**
 * The snapshot provider's detail as a test scripts it.
 */
export type ScriptedSnapshotDetail = ScriptedOperation<readonly [SnapshotId], Effect.Effect<SnapshotDetail, SnapshotNotFoundError | SnapshotProviderError>>;

/**
 * The failure of a scripted provider that holds no photograph under an id. Real providers word it each their own way;
 * what every one guarantees, and what Site tests may assert, is that the message names the id.
 */
export const noPhotograph = (id: SnapshotId) => {
  return SnapshotNotFoundError.make({
    id,
    message: `The provider holds no photograph ${id}`,
  });
};

/**
 * A scripted snapshot provider detail: by default the provider holds no photograph under any id; its calls record the
 * ids it got.
 */
export const scriptedSnapshotDetail = (): ScriptedSnapshotDetail => {
  return scriptedOperation<readonly [SnapshotId], Effect.Effect<SnapshotDetail, SnapshotNotFoundError | SnapshotProviderError>>((id) => {
    return Effect.fail(noPhotograph(id));
  });
};

/**
 * The snapshot file source as a test scripts it.
 */
export type ScriptedSnapshotFile = ScriptedOperation<readonly [SnapshotDownloadTarget], Effect.Effect<SnapshotFile, StudioFailure, Scope.Scope>>;

/**
 * A scripted snapshot file source: by default the provider delivers no file; its calls record the targets it got.
 */
export const scriptedSnapshotFile = (): ScriptedSnapshotFile => {
  return scriptedOperation<readonly [SnapshotDownloadTarget], Effect.Effect<SnapshotFile, StudioFailure, Scope.Scope>>(() => {
    return Effect.fail(fileNotDelivered());
  });
};

/**
 * The snapshot file source's whole-file read as a test scripts it.
 */
export type ScriptedSnapshotRead = ScriptedOperation<readonly [SnapshotDownloadTarget, number], Effect.Effect<SnapshotBytes, StudioFailure>>;

/**
 * A scripted snapshot file read: by default it reads what the scripted download delivers, within the cap, as the
 * deployed adapter does (`readSnapshotFile`); its calls record the targets and caps it got, and a test scripts a read
 * of its own with `answerAlways`.
 */
export const scriptedSnapshotRead = (file: ScriptedSnapshotFile): ScriptedSnapshotRead => {
  return scriptedOperation<readonly [SnapshotDownloadTarget, number], Effect.Effect<SnapshotBytes, StudioFailure>>((target, maxBytes) => {
    return readSnapshotFile(
      {
        download: file.run,
      },
      target,
      maxBytes,
    );
  });
};

/**
 * The scripted download and the scripted read of one snapshot file source: the read, unless a test scripts it, reads
 * what the download delivers.
 */
export const scriptedSnapshotFiles = () => {
  const snapshotFile = scriptedSnapshotFile();

  return {
    snapshotFile,
    snapshotRead: scriptedSnapshotRead(snapshotFile),
  };
};
