import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search';
import { Context, DateTime, Effect, Layer } from 'effect';

import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { ImageNormalizer } from '#src/features/drafts/model/image-normalizer.ts';
import { MAX_ATTACHMENT_BYTES } from '#src/features/drafts/model/image-size-limits.ts';
import { SnapshotChoiceService } from '#src/features/snapshots/lib/snapshot-choice-service.ts';
import { downloadTarget, requireRights } from '#src/features/snapshots/lib/snapshot-download-plan.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { snapshotProvenance } from '#src/features/snapshots/model/snapshot-provenance.ts';
import { requireSnapshotId } from '#src/features/snapshots/model/snapshot-scene-id.ts';
import type { SnapshotSceneRequest } from '#src/features/snapshots/model/snapshot-scene-request.ts';
import { requireSceneVariant } from '#src/features/snapshots/model/snapshot-scene-variant.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * The collaborators attaching a snapshot as a scene needs: the saved licence mode, the draft use cases, the image
 * normalizer, the snapshot detail and the file source.
 */
interface SceneServices {
  readonly choice: SnapshotChoiceService['Service'];
  readonly draft: DraftService['Service'];
  readonly normalizer: ImageNormalizer['Service'];
  readonly snapshot: SnapshotService['Service'];
  readonly snapshotFiles: SnapshotFiles['Service'];
}

/**
 * The scene's stored image: the file at the target, read into memory under the attachment size cap, as an upright JPEG,
 * which leaves the provider's original as it is.
 */
const uprightScene = Effect.fnUntraced(function* ({ normalizer, snapshotFiles }: SceneServices, target: SnapshotDownloadTarget) {
  const original = yield* snapshotFiles.read(target, MAX_ATTACHMENT_BYTES);

  return {
    data: yield* normalizer.normalize({
      data: original.data,
      mime: original.mediaType,
    }),
    mime: 'image/jpeg',
  };
});

/**
 * Attaches the snapshot the request names as the scene of its owned draft and answers the updated draft. The snapshot
 * is resolved from its provider, saved or not. Before anything is fetched, its rights are checked under the person's
 * saved licence mode, then its stated sizes choose the original, or the preview when the original is over the
 * attachment limits, and the rights are checked again for that file; the file is then read under the attachment size
 * cap, and the scene keeps where it came from and which file it is. The writes that finish the attach run to their end
 * once the file is read, normalized and validated.
 */
const attachScene = Effect.fn('Snapshots.attachScene')(function* (services: SceneServices, request: SnapshotSceneRequest) {
  const id = yield* domain(() => {
    return requireSnapshotId(request.snapshotId);
  });

  yield* services.draft.state(request);
  const licenceMode = yield* services.choice.licenceMode;
  const detail = yield* services.snapshot.detail(id);
  yield* requireRights(detail, licenceMode);

  const variant = yield* domain(() => {
    return requireSceneVariant(detail);
  });

  const target = yield* downloadTarget(detail, licenceMode, variant);
  const now = yield* DateTime.now;
  const image = yield* uprightScene(services, target);

  return yield* services.draft.attachScene({
    draftId: request.draftId,
    image,
    provenance: snapshotProvenance(detail, DateTime.formatIsoDateUtc(now), variant),
  });
});

/**
 * Builds the use case that attaches a snapshot as a draft's scene on the Snapshot Finder's detail and file source, the
 * draft use cases and the image normalizer.
 */
const make = Effect.gen(function* () {
  const services: SceneServices = {
    choice: yield* SnapshotChoiceService,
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
export class SnapshotSceneService extends Context.Service<SnapshotSceneService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-scene-service/SnapshotSceneService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
