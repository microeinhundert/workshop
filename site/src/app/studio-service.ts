import { Context, Effect, Layer } from 'effect';

import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';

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
    create: drafts.create,
    disconnect: connection.disconnect,
    edit: followUps.edit,
    read: drafts.read,
    removeReference: drafts.removeReference,
    status: drafts.status,
    update: drafts.update,
  };
});

/**
 * Generation and generation group use cases of the facade.
 */
const makeGenerationOperations = Effect.gen(function* () {
  const generations = yield* GenerationService;

  return {
    deleteGeneration: generations.delete,
    deleteGroup: generations.deleteGroup,
    generate: generations.submit,
    groupProgress: generations.groupProgress,
    groupStatus: generations.groupStatus,
    history: generations.history,
    listGenerations: generations.list,
    poll: generations.poll,
    pollGroup: generations.pollGroup,
    submitGroup: generations.submitGroup,
    waitForGeneration: generations.wait,
  };
});

/**
 * Result and preview use cases of the facade.
 */
const makeResultOperations = Effect.gen(function* () {
  const previews = yield* PreviewService;
  const results = yield* ResultService;

  return {
    download: results.download,
    image: previews.image,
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
export class CompositionService extends Context.Service<CompositionService, Effect.Success<typeof make>>()('flux-person-compose-studio/app/studio-service/CompositionService') {
  static readonly layer = Layer.effect(CompositionService, make);
}

/**
 * The operations of the application facade, as the inbound adapters call them.
 */
export type Studio = Effect.Success<typeof make>;
