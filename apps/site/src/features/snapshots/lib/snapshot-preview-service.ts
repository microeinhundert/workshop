import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Array, Context, Effect, Layer, Schema, Struct } from 'effect';

import { MAX_ATTACHMENT_BYTES } from '#src/features/drafts/model/image-size-limits.ts';
import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { MAX_INSPECTION_BYTES } from '#src/features/results/model/inspection-image.ts';
import { downloadTarget } from '#src/features/snapshots/lib/snapshot-download-plan.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { type SnapshotPreview, type SnapshotPreviewRequest, SnapshotPreviewSchema } from '#src/features/snapshots/model/snapshot-preview.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * The collaborators previewing snapshots needs: the snapshot detail, the file source and the reference preview renderer,
 * which scales images under the codec permit.
 */
interface PreviewServices {
  readonly previews: ReferencePreviews['Service'];
  readonly snapshot: SnapshotService['Service'];
  readonly snapshotFiles: SnapshotFiles['Service'];
}

/**
 * Decodes the media type of a rendered preview as one a model's host shows.
 */
const decodeMime = Schema.decodeUnknownEffect(SnapshotPreviewSchema.fields.mime);

/**
 * The failure of a preview that cannot be delivered; the cause stays on the server.
 */
const unavailable = (cause?: unknown) => {
  return PreviewUnavailableError.make({
    cause,
    message: 'The snapshot preview could not be prepared. Judge the snapshot from its source page instead.',
  });
};

/**
 * Checks a rendered preview against the size one tool answer may carry and the media types a host shows.
 */
const checkDeliverable = Effect.fnUntraced(function* (image: ImageBytes) {
  if (image.data.length > MAX_INSPECTION_BYTES) {
    return yield* unavailable();
  }

  return {
    data: image.data,
    mime: yield* Effect.mapError(decodeMime(image.mime), unavailable),
  };
});

/**
 * The preview of one snapshot: its rights are checked under the licence mode and its provider's preview file is chosen
 * from its detail before anything is fetched; the file is then read under the attachment size cap from an allowed host,
 * and scaled down to the preview bound under the codec permit.
 */
const previewOf = Effect.fnUntraced(function* (services: PreviewServices, mode: LicenceMode, id: SnapshotId) {
  const detail = yield* services.snapshot.detail(id);
  const target = yield* downloadTarget(detail, mode, 'preview');
  const file = yield* services.snapshotFiles.read(target, MAX_ATTACHMENT_BYTES);

  const image = yield* services.previews.render({
    data: file.data,
    mime: file.mediaType,
  });

  const deliverable = yield* checkDeliverable(image);

  return {
    ...deliverable,
    id,
    original: Struct.pick(detail.original, ['height', 'width']),
    size: deliverable.data.length,
    title: detail.title,
  } satisfies SnapshotPreview;
});

/**
 * Previews the snapshots the request names, each once, one after the other to bound memory use.
 */
const preview = Effect.fn('Snapshots.preview')(function* (services: PreviewServices, request: SnapshotPreviewRequest) {
  const previews = yield* Effect.forEach(
    Array.dedupe(request.ids),
    (id) => {
      return previewOf(services, request.licenceMode, id);
    },
    {
      concurrency: 1,
    },
  );

  return {
    previews,
  };
});

/**
 * Builds the use case that previews snapshots on the Snapshot Finder's detail and file source and the preview renderer.
 */
const make = Effect.gen(function* () {
  const services: PreviewServices = {
    previews: yield* ReferencePreviews,
    snapshot: yield* SnapshotService,
    snapshotFiles: yield* SnapshotFiles,
  };

  return {
    preview: (request: SnapshotPreviewRequest) => {
      return preview(services, request);
    },
  };
});

/**
 * The use case that previews snapshots, given their ids, at a bounded size, so a model can judge free space, crowding
 * and lighting without any snapshot becoming a Studio image.
 */
export class SnapshotPreviewService extends Context.Service<SnapshotPreviewService>()('@studio/site/features/snapshots/lib/snapshot-preview-service/SnapshotPreviewService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
