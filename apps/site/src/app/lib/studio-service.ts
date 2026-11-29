import { Context, Effect, Layer } from 'effect';

import { ConnectionService } from '#src/features/connections/lib/connection-service.ts';
import { DraftService } from '#src/features/drafts/lib/draft-service.ts';
import { FollowUpService } from '#src/features/generations/lib/follow-up-service.ts';
import { GenerationService } from '#src/features/generations/lib/generation-service.ts';
import { InspectionService } from '#src/features/results/lib/inspection-service.ts';
import { PreviewService } from '#src/features/results/lib/preview-service.ts';
import { ReferenceService } from '#src/features/results/lib/reference-service.ts';
import { ResultService } from '#src/features/results/lib/result-service.ts';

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
  const drafts = yield* DraftService;
  const followUps = yield* FollowUpService;

  return {
    attachImage: drafts.attachImage,
    connect: connection.connect,
    create: committed(drafts.create),
    disconnect: committed(connection.disconnect),
    draftState: drafts.state,
    edit: committed(followUps.edit),
    read: drafts.read,
    removeReference: committed(drafts.removeReference),
    status: drafts.status,
    update: committed(drafts.update),
  };
});

/**
 * Generation and generation group use cases of the facade.
 */
const makeGenerationOperations = Effect.gen(function* () {
  const generations = yield* GenerationService;

  return {
    addToGroup: generations.addToGroup,
    deleteGeneration: committed(generations.delete),
    deleteGroup: committed(generations.deleteGroup),
    favorite: committed(generations.favorite),
    generate: generations.submit,
    generationProgress: generations.generationProgress,
    groupProgress: generations.groupProgress,
    groupStatus: generations.groupStatus,
    history: generations.history,
    listFavorites: generations.listFavorites,
    listGenerations: generations.list,
    listGroups: generations.listGroups,
    listImages: generations.listImages,
    poll: generations.poll,
    pollGroup: generations.pollGroup,
    repeat: generations.repeat,
    submitGroup: generations.submitGroup,
    unfavorite: committed(generations.unfavorite),
    waitForGeneration: generations.wait,
  };
});

/**
 * Result, preview and reference image use cases of the facade.
 */
const makeResultOperations = Effect.gen(function* () {
  const inspection = yield* InspectionService;
  const previews = yield* PreviewService;
  const references = yield* ReferenceService;
  const results = yield* ResultService;

  return {
    download: results.download,
    image: previews.image,
    inspectImage: inspection.inspectImage,
    referenceDownload: references.download,
    referenceImage: references.image,
    result: results.result,
    resultChunk: results.resultChunk,
    resultInfo: previews.resultInfo,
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
  };
});

/**
 * The application facade as a service: the inbound adapters resolve it to reach every use case.
 */
export class StudioService extends Context.Service<StudioService>()('@studio/site/app/lib/studio-service/StudioService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}

/**
 * The operations of the application facade, as the inbound adapters call them.
 */
export type Studio = (typeof StudioService)['Service'];
