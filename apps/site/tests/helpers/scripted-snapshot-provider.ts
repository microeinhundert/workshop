import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import type { SnapshotDownloadTarget } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { SnapshotNotFoundError, type SnapshotProviderError } from '@studio/image-search/shared/model/snapshot-failures.ts';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { ProviderPage, ProviderSearch } from '@studio/image-search/shared/model/snapshot-provider.ts';
import { type ScriptedOperation, scriptedOperation } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Option, type Scope } from 'effect';

import { fileNotDelivered } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import type { SnapshotFile } from '#src/features/snapshots/model/snapshot-files.ts';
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
 * A scripted snapshot provider detail: by default the provider holds no photograph under any id; its calls record the
 * ids it got.
 */
export const scriptedSnapshotDetail = (): ScriptedSnapshotDetail => {
  return scriptedOperation<readonly [SnapshotId], Effect.Effect<SnapshotDetail, SnapshotNotFoundError | SnapshotProviderError>>((id) => {
    return Effect.fail(
      SnapshotNotFoundError.make({
        id,
        message: `The provider holds no photograph ${id}`,
      }),
    );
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
