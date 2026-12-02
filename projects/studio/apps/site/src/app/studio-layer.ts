import { Layer } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { ConnectionService } from '#src/features/connections/lib/connection-service.ts';
import { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { FollowUpService } from '#src/features/generations/lib/follow-up-service.ts';
import { GenerationAccess } from '#src/features/generations/lib/generation-access.ts';
import { GenerationService } from '#src/features/generations/lib/generation-service.ts';
import { StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { InspectionService } from '#src/features/results/lib/inspection-service.ts';
import { PreviewService } from '#src/features/results/lib/preview-service.ts';
import { ReferenceService } from '#src/features/results/lib/reference-service.ts';
import { ResultCardService } from '#src/features/results/lib/result-card-service.ts';
import { ResultService } from '#src/features/results/lib/result-service.ts';
import { SnapshotDownloadService } from '#src/features/snapshots/lib/snapshot-download-service.ts';
import { SnapshotPreviewService } from '#src/features/snapshots/lib/snapshot-preview-service.ts';
import { SnapshotSceneService } from '#src/features/snapshots/lib/snapshot-scene-service.ts';
import { SnapshotService } from '#src/features/snapshots/lib/snapshot-service.ts';

/**
 * Stacks the draft, generation, stored result, result, preview and reference image services; each service sees the
 * services wired below it, and the generation checks reach the previews only through their preparation port.
 */
const generationLayer = () => {
  const generationAccess = GenerationAccess.layerNoDeps.pipe(Layer.provideMerge(DraftAccess.layer));
  const storedResult = StoredResult.layerNoDeps.pipe(Layer.provideMerge(generationAccess));
  const drafts = DraftService.layerNoDeps.pipe(Layer.provideMerge(storedResult));
  const followUps = FollowUpService.layerNoDeps.pipe(Layer.provideMerge(drafts));
  const previews = PreviewService.layerNoDeps.pipe(Layer.provide(storedResult));
  const generations = GenerationService.layerNoDeps.pipe(Layer.provide(PreviewService.preparationLayerNoDeps.pipe(Layer.provide(previews))), Layer.provideMerge(followUps));
  const results = ResultService.layerNoDeps.pipe(Layer.provide(storedResult));
  const references = ReferenceService.layerNoDeps.pipe(Layer.provide(generationAccess));

  const readings = Layer.mergeAll(InspectionService.layerNoDeps, ResultCardService.layerNoDeps).pipe(Layer.provide(Layer.mergeAll(storedResult, previews)));

  return Layer.mergeAll(generations, results, previews, references, readings);
};

/**
 * Stacks the Snapshot Finder's search, download, preview and scene services over the services below them: the scene
 * attaches through the draft service.
 */
const snapshotLayer = () => {
  return Layer.mergeAll(SnapshotDownloadService.layerNoDeps, SnapshotPreviewService.layerNoDeps, SnapshotSceneService.layerNoDeps).pipe(Layer.provideMerge(SnapshotService.layerNoDeps));
};

/**
 * The Studio facade over every use case, built once per application on the global adapters (provider, chat
 * images, previews, the snapshot provider, randomness). The signed-in user's repositories are request-scoped, so the use cases resolve
 * them per call from the context each request provides.
 */
export const studioLayer = StudioService.layerNoDeps.pipe(Layer.provide(Layer.mergeAll(ConnectionService.layerNoDeps, snapshotLayer().pipe(Layer.provideMerge(generationLayer())))));
