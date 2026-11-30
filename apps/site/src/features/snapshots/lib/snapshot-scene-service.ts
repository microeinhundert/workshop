import type { SnapshotDownloadTarget } from '@studio/image-search/shared/model/snapshot-download-target.ts';
import { Context, DateTime, Effect, Layer, Stream } from 'effect';

import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { ImageNormalizer } from '#src/features/drafts/model/image-normalizer.ts';
import { planDownload } from '#src/features/snapshots/lib/snapshot-download-plan.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { snapshotProvenance } from '#src/features/snapshots/model/snapshot-provenance.ts';
import { requireSnapshotId } from '#src/features/snapshots/model/snapshot-scene-id.ts';
import type { SnapshotSceneRequest } from '#src/features/snapshots/model/snapshot-scene-request.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * The collaborators attaching a snapshot as a scene needs: the draft use cases, the image normalizer, the snapshot
 * detail and the file source.
 */
interface SceneServices {
  readonly draft: DraftService['Service'];
  readonly normalizer: ImageNormalizer['Service'];
  readonly snapshot: SnapshotService['Service'];
  readonly snapshotFiles: SnapshotFiles['Service'];
}

/**
 * The file at the target, byte for byte, read within the scope of its download, which closes with it.
 */
const originalBytes = Effect.fnUntraced(function* (snapshotFiles: SceneServices['snapshotFiles'], target: SnapshotDownloadTarget) {
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const file = yield* snapshotFiles.download(target);

      return {
        data: yield* Stream.mkUint8Array(file.body),
        mime: file.mediaType,
      };
    }),
  );
});

/**
 * The scene's stored image: the file at the target as an upright JPEG, which leaves the provider's original as it is.
 */
const uprightScene = Effect.fnUntraced(function* ({ normalizer, snapshotFiles }: SceneServices, target: SnapshotDownloadTarget) {
  const original = yield* originalBytes(snapshotFiles, target);

  return {
    data: yield* normalizer.normalize(original),
    mime: 'image/jpeg',
  };
});

/**
 * Attaches the snapshot the request names as the scene of its owned draft and answers the updated draft. The snapshot
 * is resolved from its provider, saved or not, and its rights are checked again under the request's licence mode
 * before anything is fetched; the original is fetched under the download policy, and the scene keeps where it came
 * from. Only the writes that finish the attach run to their end once the original is downloaded.
 */
const attachScene = Effect.fn('SnapshotScenes.attachScene')(function* (services: SceneServices, request: SnapshotSceneRequest) {
  const id = yield* domain(() => {
    return requireSnapshotId(request.snapshotId);
  });

  yield* services.draft.state(request);

  const { detail, target } = yield* planDownload(services.snapshot, {
    id,
    licenceMode: request.licenceMode,
    variant: 'original',
  });

  const image = yield* uprightScene(services, target);
  const now = yield* DateTime.now;

  return yield* services.draft.attachScene({
    draftId: request.draftId,
    image,
    provenance: snapshotProvenance(detail, DateTime.formatIsoDateUtc(now)),
  });
});

/**
 * Builds the use case that attaches a snapshot as a draft's scene on the Snapshot Finder's detail and file source, the
 * draft use cases and the image normalizer.
 */
const make = Effect.gen(function* () {
  const services: SceneServices = {
    draft: yield* DraftService,
    normalizer: yield* ImageNormalizer,
    snapshot: yield* SnapshotService,
    snapshotFiles: yield* SnapshotFiles,
  };

  return {
    attach: (request: SnapshotSceneRequest) => {
      return attachScene(services, request);
    },
  };
});

/**
 * The use case that attaches a snapshot, given its snapshot id, as the scene of a draft, with where it came from.
 */
export class SnapshotSceneService extends Context.Service<SnapshotSceneService>()('@studio/site/features/snapshots/lib/snapshot-scene-service/SnapshotSceneService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
