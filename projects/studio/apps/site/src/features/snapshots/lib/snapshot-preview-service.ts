import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Context, Duration, Effect, Layer, Schema, Struct } from 'effect';

import { MAX_ATTACHMENT_BYTES } from '#src/features/drafts/model/image-size-limits.ts';
import { MAX_PREVIEW_SIDE, ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { MAX_INSPECTION_BYTES } from '#src/features/results/model/inspection-image.ts';
import { downloadTarget } from '#src/features/snapshots/lib/snapshot-download-plan.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { type SnapshotPreview, type SnapshotPreviewRequest, SnapshotPreviewSchema } from '#src/features/snapshots/model/snapshot-preview.ts';
import { fairPermitLine, type FairPermitLine } from '#src/shared/lib/fair-permit-line.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';

/**
 * The collaborators previewing snapshots needs: the snapshot detail, the file source and the reference preview renderer,
 * which scales images under the codec permit.
 */
interface PreviewServices {
  readonly previewLine: FairPermitLine;
  readonly previews: ReferencePreviews['Service'];
  readonly snapshot: SnapshotService['Service'];
  readonly snapshotFiles: SnapshotFiles['Service'];
}

/**
 * Decodes the media type of a rendered preview as one a model's host shows.
 */
const decodeMime = Schema.decodeUnknownEffect(SnapshotPreviewSchema.fields.mime);

/**
 * The failure of the preview of a snapshot that cannot be delivered, naming the snapshot; the cause stays on the server.
 */
const unavailable = (id: SnapshotId, cause?: unknown) => {
  return PreviewUnavailableError.make({
    cause,
    message: `The preview of snapshot ${id} could not be prepared. Judge the snapshot from its source page instead.`,
  });
};

/**
 * The line of previews: one at a time across requests, and a request waits 15 s for its turn, a little longer than the
 * codec permit's own 10 s wait, since the holder before it reads its file and then waits for that permit. A ticket that
 * holds the permit goes stale after two minutes: the wait, the minute {@link PREVIEW_READ_DEADLINE} holds the file read to, and the 45 s the codec permit allows
 * its waiter (10 s wait, 5 s of I/O, 30 s of codec work), so a fiber workerd dropped without leaving the line blocks the
 * others no longer than that.
 */
const PREVIEW_LINE = {
  checkInterval: Duration.millis(50),
  maxWait: Duration.seconds(15),
  permits: 1,
  staleAge: Duration.minutes(2),
};

/**
 * The longest a preview's file read may take inside the line: the stale age of a ticket counts on it, so a slower read
 * fails the preview instead of outliving its ticket and letting the next request read beside it.
 */
const PREVIEW_READ_DEADLINE = Duration.minutes(1);

/**
 * What previewing a set of snapshots is held to: the licence mode and how many bytes one preview may have, which is the
 * share of one tool answer each of the previews gets.
 */
interface PreviewPlan {
  readonly licenceMode: LicenceMode;
  readonly maxBytes: number;
}

/**
 * Checks a rendered preview against its share of the size one tool answer may carry and the media types a host shows.
 */
const checkDeliverable = Effect.fnUntraced(function* (id: SnapshotId, maxBytes: number, image: ImageBytes) {
  if (image.data.length > maxBytes) {
    return yield* unavailable(id);
  }

  return {
    data: image.data,
    mime: yield* Effect.mapError(decodeMime(image.mime), (cause) => {
      return unavailable(id, cause);
    }),
  };
});

/**
 * Reads a snapshot's preview file and scales it, a failure to scale it naming the snapshot. It runs in the line of
 * previews, one at a time across requests: the codec permit admits one renderer at a time, but the read of up to 9 MiB
 * happens before it, so without the line every request waiting for the permit would hold its buffer next to the decode
 * in a 128 MiB isolate. A request waiting in the line holds no bytes.
 */
const readAndRender = Effect.fnUntraced(function* (services: PreviewServices, id: SnapshotId, target: SnapshotDownloadTarget) {
  const file = yield* services.snapshotFiles.read(target, MAX_ATTACHMENT_BYTES).pipe(
    Effect.timeoutOrElse({
      duration: PREVIEW_READ_DEADLINE,
      orElse: () => {
        return unavailable(id);
      },
    }),
  );

  const rendered = yield* Effect.mapError(
    services.previews.render(
      Effect.succeed({
        data: file.data,
        mime: file.mediaType,
      }),
      MAX_PREVIEW_SIDE,
      Effect.succeed(true),
    ),
    (cause) => {
      return unavailable(id, cause);
    },
  );

  return yield* Effect.mapError(Effect.fromOption(rendered), () => {
    return unavailable(id);
  });
});

/**
 * The preview of one snapshot: its rights are checked under the licence mode and its provider's preview file is chosen
 * from its detail before anything is fetched; the file is then read under the attachment size cap from an allowed host,
 * and scaled down to the preview bound under the codec permit. A failure to scale it names the snapshot.
 */
const previewOf = Effect.fnUntraced(function* (services: PreviewServices, plan: PreviewPlan, id: SnapshotId) {
  const detail = yield* services.snapshot.detail(id);
  const target = yield* downloadTarget(detail, plan.licenceMode, 'preview');

  const image = yield* services.previewLine.withPermit(() => {
    return unavailable(id);
  })(readAndRender(services, id, target));

  const deliverable = yield* checkDeliverable(id, plan.maxBytes, image);

  const preview: SnapshotPreview = {
    ...deliverable,
    id,
    original: Struct.pick(detail.original, ['height', 'width']),
    size: deliverable.data.length,
    title: detail.title,
  };

  return preview;
});

/**
 * Previews the snapshots the request names, each once, one after the other to bound memory use; the previews together stay
 * within `MAX_INSPECTION_BYTES`, each with an equal share.
 */
const preview = Effect.fn('Snapshots.preview')(function* (services: PreviewServices, request: SnapshotPreviewRequest) {
  const ids = Array.dedupe(request.ids);

  const plan: PreviewPlan = {
    licenceMode: request.licenceMode,
    maxBytes: Math.floor(MAX_INSPECTION_BYTES / ids.length),
  };

  const previews = yield* Effect.forEach(
    ids,
    (id) => {
      return previewOf(services, plan, id);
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
    previewLine: yield* fairPermitLine(PREVIEW_LINE),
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
export class SnapshotPreviewService extends Context.Service<SnapshotPreviewService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-preview-service/SnapshotPreviewService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
