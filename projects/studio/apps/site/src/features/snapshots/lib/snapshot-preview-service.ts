import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Context, Duration, Effect, Filter, Layer, Number, Schema, Struct } from 'effect';
import { Base64 } from 'effect/encoding';

import { MAX_ATTACHMENT_BYTES } from '#src/features/drafts/model/image-size-limits.ts';
import { MAX_PREVIEW_SIDE, ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { cardPreviewPlan, MAX_CARD_PREVIEW_TOTAL_BYTES } from '#src/features/results/model/result-card-budget.ts';
import { downloadTarget } from '#src/features/snapshots/lib/snapshot-download-plan.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import type { SnapshotCardRequest, SnapshotCardTile } from '#src/features/snapshots/model/snapshot-card.ts';
import { type SnapshotBytes, SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { MAX_SNAPSHOT_PREVIEW_BYTES } from '#src/features/snapshots/model/snapshot-preview-bytes.ts';
import { type SnapshotPreview, type SnapshotPreviewRequest, SnapshotPreviewSchema } from '#src/features/snapshots/model/snapshot-preview.ts';
import { fairPermitLine, type FairPermitLine } from '#src/shared/lib/fair-permit-line.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { PreviewUnavailableError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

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
 * holds the permit goes stale after three minutes: the wait, the minute {@link PREVIEW_READ_DEADLINE} holds the file read
 * to, and twice the 45 s the codec permit allows its waiter (10 s wait, 5 s of I/O, 30 s of codec work), since a card's
 * picture renders at up to two sides under one ticket (`cardPreviewPlan`), so a fiber workerd dropped without leaving the
 * line blocks the others no longer than that.
 */
const PREVIEW_LINE = {
  checkInterval: Duration.millis(50),
  maxWait: Duration.seconds(15),
  permits: 1,
  staleAge: Duration.minutes(3),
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
 * Reads a snapshot's preview file under the attachment size cap, failing as unavailable once the read outlives
 * {@link PREVIEW_READ_DEADLINE}.
 */
const readPreviewFile = (services: PreviewServices, id: SnapshotId, target: SnapshotDownloadTarget) => {
  return services.snapshotFiles.read(target, MAX_ATTACHMENT_BYTES).pipe(
    Effect.timeoutOrElse({
      duration: PREVIEW_READ_DEADLINE,
      orElse: () => {
        return unavailable(id);
      },
    }),
  );
};

/**
 * A snapshot's preview file held in memory, with the snapshot it belongs to.
 */
interface HeldFile {
  readonly file: SnapshotBytes;
  readonly id: SnapshotId;
}

/**
 * The file scaled down so its longer side is at most `maxSide`, a failure to scale it naming the snapshot.
 */
const renderAt = Effect.fnUntraced(function* (services: PreviewServices, { file, id }: HeldFile, maxSide: number) {
  const rendered = yield* Effect.mapError(
    services.previews.render(
      Effect.succeed({
        data: file.data,
        mime: file.mediaType,
      }),
      maxSide,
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
 * Reads a snapshot's preview file and scales it to the preview bound. It runs in the line of previews, one at a time
 * across requests: the codec permit admits one renderer at a time, but the read of up to 9 MiB happens before it, so
 * without the line every request waiting for the permit would hold its buffer next to the decode in a 128 MiB isolate.
 * A request waiting in the line holds no bytes.
 */
const readAndRender = Effect.fnUntraced(function* (services: PreviewServices, id: SnapshotId, target: SnapshotDownloadTarget) {
  const file = yield* readPreviewFile(services, id, target);

  return yield* renderAt(
    services,
    {
      file,
      id,
    },
    MAX_PREVIEW_SIDE,
  );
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
 * within `MAX_SNAPSHOT_PREVIEW_BYTES`, each with an equal share.
 */
const preview = Effect.fn('Snapshots.preview')(function* (services: PreviewServices, request: SnapshotPreviewRequest) {
  const ids = Array.dedupe(request.ids);

  const plan: PreviewPlan = {
    licenceMode: request.licenceMode,
    maxBytes: Math.floor(MAX_SNAPSHOT_PREVIEW_BYTES / ids.length),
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
 * What showing a set of snapshots as a card is held to: the licence mode, the sides to scale each picture to, largest
 * first, and how many bytes one picture may have, which is its share of the card's budget.
 */
interface TilePlan {
  readonly licenceMode: LicenceMode;
  readonly maxBytes: number;
  readonly sides: readonly number[];
}

/**
 * Takes a rendered picture that fits its share of the card's budget and passes over one that does not.
 */
const withinShare = (maxBytes: number) => {
  return Filter.fromPredicate((image: ImageBytes) => {
    return image.data.length <= maxBytes;
  });
};

/**
 * The file scaled to the largest of the plan's sides whose picture fits its share of the card's budget; a picture that
 * fits at no side is unavailable.
 */
const fittingPicture = Effect.fnUntraced(function* (services: PreviewServices, plan: TilePlan, held: HeldFile) {
  const fitting = yield* Effect.findFirstFilter(plan.sides, (side) => {
    return Effect.map(renderAt(services, held, side), withinShare(plan.maxBytes));
  });

  return yield* Effect.mapError(Effect.fromOption(fitting), () => {
    return unavailable(held.id);
  });
});

/**
 * The picture of a snapshot's tile: its rights are checked under the licence mode before anything is fetched, then its
 * preview file is read and scaled in the line of previews, as a `snapshot_inspect` preview is.
 */
const pictureOf = Effect.fnUntraced(function* (services: PreviewServices, plan: TilePlan, detail: SnapshotDetail) {
  const target = yield* downloadTarget(detail, plan.licenceMode, 'preview');

  const image = yield* services.previewLine.withPermit(() => {
    return unavailable(detail.id);
  })(
    Effect.flatMap(readPreviewFile(services, detail.id, target), (file) => {
      return fittingPicture(services, plan, {
        file,
        id: detail.id,
      });
    }),
  );

  return {
    data: Base64.encode(image.data),
    mime: yield* Effect.mapError(decodeMime(image.mime), (cause) => {
      return unavailable(detail.id, cause);
    }),
  };
});

/**
 * Logs why a tile shows no picture, by the kind of its failure; the note reaches the model and the cause stays here.
 */
const logMissingPicture = (error: StudioFailure) => {
  return Effect.logWarning('snapshot_card_picture_unavailable').pipe(
    Effect.annotateLogs({
      failure: error._tag,
    }),
  );
};

/**
 * The tile of a snapshot whose detail was read: its title, and its picture or the note that says why it has none.
 */
const titledTile = Effect.fnUntraced(function* (services: PreviewServices, plan: TilePlan, id: SnapshotId) {
  const detail = yield* services.snapshot.detail(id);

  return yield* Effect.match(Effect.tapError(pictureOf(services, plan, detail), logMissingPicture), {
    onFailure: (error): SnapshotCardTile => {
      return {
        id,
        note: error.message,
        title: detail.title,
      };
    },
    onSuccess: (shown): SnapshotCardTile => {
      return {
        id,
        picture: shown,
        title: detail.title,
      };
    },
  });
});

/**
 * The tile of one snapshot of a card; a snapshot whose detail cannot be read keeps its tile, with the note that says
 * why, so the other snapshots still show.
 */
const tileOf = (services: PreviewServices, plan: TilePlan, id: SnapshotId) => {
  return Effect.catch(titledTile(services, plan, id), (error) => {
    return Effect.succeed<SnapshotCardTile>({
      id,
      note: error.message,
    });
  });
};

/**
 * Shows the snapshots the request names as a card, each once, one after the other to bound memory use; the pictures
 * together stay within `MAX_CARD_PREVIEW_TOTAL_BYTES`, each with an equal share no larger than a card's image may take.
 */
const card = Effect.fn('Snapshots.card')(function* (services: PreviewServices, request: SnapshotCardRequest) {
  const ids = Array.dedupe(request.ids);
  const { maxBytes, widths } = cardPreviewPlan(ids.length);

  const plan: TilePlan = {
    licenceMode: request.licenceMode,
    maxBytes: Number.min(maxBytes, Math.floor(MAX_CARD_PREVIEW_TOTAL_BYTES / ids.length)),
    sides: widths,
  };

  const snapshots = yield* Effect.forEach(
    ids,
    (id) => {
      return tileOf(services, plan, id);
    },
    {
      concurrency: 1,
    },
  );

  return {
    snapshots,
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
    card: (request: SnapshotCardRequest) => {
      return card(services, request);
    },
    preview: (request: SnapshotPreviewRequest) => {
      return preview(services, request);
    },
  };
});

/**
 * The use case that previews snapshots, given their ids, at a bounded size, so a model can judge free space, crowding
 * and lighting, or the person can see them on a card, without any snapshot becoming a Studio image.
 */
export class SnapshotPreviewService extends Context.Service<SnapshotPreviewService>()('@microeinhundert/studio-site/features/snapshots/lib/snapshot-preview-service/SnapshotPreviewService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
