import { Context, Effect, Layer } from 'effect';

import { ConnectionService } from '#src/features/connections/lib/connection-service.ts';
import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { FollowUpService } from '#src/features/generations/lib/follow-up-service.ts';
import { GenerationService } from '#src/features/generations/lib/generation-service.ts';
import { PreviewService } from '#src/features/results/lib/preview-service.ts';
import { ReferenceService } from '#src/features/results/lib/reference-service.ts';
import { ResultCardService } from '#src/features/results/lib/result-card-service.ts';
import { ResultService } from '#src/features/results/lib/result-service.ts';
import { SnapshotChoiceService } from '#src/features/snapshots/lib/snapshot-choice-service.ts';
import { SnapshotCollectionService } from '#src/features/snapshots/lib/snapshot-collection-service.ts';
import { SnapshotDownloadService } from '#src/features/snapshots/lib/snapshot-download-service.ts';
import { SnapshotPreviewService } from '#src/features/snapshots/lib/snapshot-preview-service.ts';
import { SnapshotSavedService } from '#src/features/snapshots/lib/snapshot-saved-service.ts';
import { SnapshotSceneService } from '#src/features/snapshots/lib/snapshot-scene-service.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';
import { eraseUserData } from '#src/shared/lib/erase-user-data.ts';

/**
 * Makes an operation that calls no provider and downloads nothing (it reads and writes the user's storage only) run to
 * its end: a client disconnect, which interrupts a request's fiber, never leaves its write half done. Operations that
 * call the provider or download first protect only their write steps, and are not wrapped.
 */
const committed = <Args extends readonly unknown[], Success, Failure, Requirements>(operation: (...args: Args) => Effect.Effect<Success, Failure, Requirements>) => {
  return (...args: Args) => {
    return Effect.uninterruptible(operation(...args));
  };
};

/**
 * Connection, draft and follow-up use cases of the facade.
 */
const makeDraftOperations = Effect.gen(function* () {
  const connection = yield* ConnectionService;
  const draft = yield* DraftService;
  const followUp = yield* FollowUpService;

  return {
    attachImage: draft.attachImage,
    connect: connection.connect,
    create: committed(draft.create),
    disconnect: committed(connection.disconnect),
    draftState: draft.state,
    edit: committed(followUp.edit),
    eraseAll: committed(eraseUserData),
    read: draft.read,
    removeReference: committed(draft.removeReference),
    requestReference: draft.requestReference,
    status: draft.status,
    thumbnails: draft.thumbnails,
    update: committed(draft.update),
  };
});

/**
 * Generation and generation group use cases of the facade.
 */
const makeGenerationOperations = Effect.gen(function* () {
  const generation = yield* GenerationService;

  return {
    addToGroup: generation.addToGroup,
    deleteDraft: committed(generation.deleteDraft),
    deleteGeneration: committed(generation.delete),
    deleteGroup: committed(generation.deleteGroup),
    favorite: committed(generation.favorite),
    generate: generation.submit,
    generationProgress: generation.generationProgress,
    groupProgress: generation.groupProgress,
    groupStatus: generation.groupStatus,
    history: generation.history,
    listFavorites: generation.listFavorites,
    listGenerations: generation.list,
    listGroups: generation.listGroups,
    listImages: generation.listImages,
    pollGroup: generation.pollGroup,
    repeat: generation.repeat,
    submitGroup: generation.submitGroup,
    unfavorite: committed(generation.unfavorite),
    waitForGeneration: generation.wait,
  };
});

/**
 * Result, preview and reference image use cases of the facade.
 */
const makeResultOperations = Effect.gen(function* () {
  const preview = yield* PreviewService;
  const reference = yield* ReferenceService;
  const resultCard = yield* ResultCardService;
  const result = yield* ResultService;

  return {
    download: result.download,
    image: preview.image,
    referenceDownload: reference.download,
    referenceImage: reference.image,
    result: result.result,
    resultCardFacts: resultCard.facts,
    resultInfo: preview.resultInfo,
  };
});

/**
 * The use cases on the person's snapshot collections, whose writes run to their end.
 */
const makeSnapshotCollectionOperations = Effect.gen(function* () {
  const snapshotCollection = yield* SnapshotCollectionService;

  return {
    addToSnapshotCollection: committed(snapshotCollection.addToSnapshotCollection),
    createSnapshotCollection: committed(snapshotCollection.createSnapshotCollection),
    deleteSnapshotCollection: committed(snapshotCollection.deleteSnapshotCollection),
    listSnapshotCollectionMembers: snapshotCollection.listSnapshotCollectionMembers,
    listSnapshotCollections: snapshotCollection.listSnapshotCollections,
    listSnapshotMemberships: snapshotCollection.listSnapshotMemberships,
    removeFromSnapshotCollection: committed(snapshotCollection.removeFromSnapshotCollection),
    renameSnapshotCollection: committed(snapshotCollection.renameSnapshotCollection),
  };
});

/**
 * The Snapshot Finder's operations: the gallery's search, one snapshot's detail, its file and its attribution manifest,
 * previews of snapshots at a bounded size, attaching a snapshot as a draft's scene, and what the person chose of the
 * snapshots (favorites with their rating and notes, rejections, search defaults and collections), whose writes run to
 * their end. The attach calls the provider and downloads first and protects only its write steps, so it is not wrapped;
 * neither is the preview, which only reads.
 */
const makeSnapshotOperations = Effect.gen(function* () {
  const snapshotChoice = yield* SnapshotChoiceService;
  const snapshotSaved = yield* SnapshotSavedService;
  const snapshot = yield* SnapshotService;
  const snapshotDownload = yield* SnapshotDownloadService;
  const snapshotPreview = yield* SnapshotPreviewService;
  const snapshotScene = yield* SnapshotSceneService;

  return {
    ...(yield* makeSnapshotCollectionOperations),
    assessSnapshot: committed(snapshotChoice.assessSnapshot),
    attachSnapshotScene: snapshotScene.attach,
    favoriteSnapshot: committed(snapshotChoice.favoriteSnapshot),
    findSnapshots: snapshot.find,
    inspectSnapshots: snapshotPreview.preview,
    listFavoriteSnapshots: snapshotChoice.listFavoriteSnapshots,
    listSnapshotRejections: snapshotChoice.listSnapshotRejections,
    readSavedSnapshots: snapshotSaved.readSavedSnapshots,
    readSnapshotPreferences: snapshotChoice.readSnapshotPreferences,
    saveSnapshotPreferences: committed(snapshotChoice.saveSnapshotPreferences),
    searchSnapshots: snapshot.search,
    setSnapshotRejection: committed(snapshotChoice.setSnapshotRejection),
    showSnapshots: snapshotPreview.card,
    snapshotAttribution: snapshotDownload.attribution,
    snapshotDetail: snapshot.detail,
    snapshotFile: snapshotDownload.file,
    unfavoriteSnapshot: committed(snapshotChoice.unfavoriteSnapshot),
  };
});

/**
 * Builds the single application facade the inbound adapters talk to, combining the use cases
 * of every feature slice under one flat set of operation names.
 */
const make = Effect.gen(function* () {
  return {
    ...(yield* makeDraftOperations),
    ...(yield* makeGenerationOperations),
    ...(yield* makeResultOperations),
    ...(yield* makeSnapshotOperations),
  };
});

/**
 * The application facade as a service: the inbound adapters resolve it to reach every use case.
 */
export class StudioService extends Context.Service<StudioService>()('@microeinhundert/studio-site/app/lib/studio-service/StudioService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}

/**
 * The operations of the application facade, as the inbound adapters call them.
 */
export type Studio = (typeof StudioService)['Service'];
