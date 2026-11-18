import { Context, Effect, Layer } from 'effect';

import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { BulkService } from '@/features/generations/lib/bulk-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';
import type { GenerationRef } from '@/shared/model/identity';

const make = Effect.gen(function* () {
  const bulk = yield* BulkService;
  const connection = yield* ConnectionService;
  const drafts = yield* DraftService;
  const followUps = yield* FollowUpService;
  const generations = yield* GenerationService;
  const previews = yield* PreviewService;
  const results = yield* ResultService;

  const poll = Effect.fn('Studio.poll')(function* (ref: GenerationRef, timeout?: number) {
    const value = yield* generations.poll(ref, timeout);
    yield* bulk.refreshMember(ref);
    return value;
  });

  const waitForGeneration = Effect.fn('Studio.wait')(function* (ref: GenerationRef, seconds?: number) {
    const value = yield* generations.waitForGeneration(ref, seconds);
    yield* bulk.refreshMember(ref);
    return value;
  });

  return {
    attachImage: drafts.attachImage,
    bulkStatus: bulk.status,
    connect: connection.connect,
    create: drafts.create,
    deleteBulk: bulk.delete,
    deleteGeneration: bulk.deleteItem,
    disconnect: connection.disconnect,
    download: results.download,
    edit: followUps.edit,
    generate: generations.generate,
    generateBulk: bulk.generate,
    history: generations.history,
    image: previews.image,
    listGenerations: generations.listGenerations,
    poll,
    pollBulk: bulk.poll,
    preview: previews.preview,
    read: drafts.read,
    removeReference: drafts.removeReference,
    result: results.result,
    resultChunk: results.resultChunk,
    status: drafts.status,
    update: drafts.update,
    waitForGeneration,
  };
});

export class CompositionService extends Context.Service<CompositionService, Effect.Success<typeof make>>()('Studio/Application') {
  static readonly layer = Layer.effect(CompositionService, make);
}

export type Studio = Effect.Success<typeof make>;
