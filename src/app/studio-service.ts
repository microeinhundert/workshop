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
  const followUps = yield* FollowUpService;
  const bulk = yield* BulkService,
    drafts = yield* DraftService,
    generations = yield* GenerationService;
  const connection = yield* ConnectionService,
    previews = yield* PreviewService,
    results = yield* ResultService;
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
    poll: Effect.fn('Studio.poll')(function* (ref: GenerationRef, timeout?: number) {
      const value = yield* generations.poll(ref, timeout);
      yield* bulk.refreshMember(ref);
      return value;
    }),
    pollBulk: bulk.poll,
    preview: previews.preview,
    read: drafts.read,
    removeReference: drafts.removeReference,
    result: results.result,
    resultChunk: results.resultChunk,
    status: drafts.status,
    update: drafts.update,
    waitForGeneration: Effect.fn('Studio.wait')(function* (ref: GenerationRef, seconds = 0) {
      const value = yield* generations.waitForGeneration(ref, seconds);
      yield* bulk.refreshMember(ref);
      return value;
    }),
  };
});

export class CompositionService extends Context.Service<CompositionService, Effect.Success<typeof make>>()('Studio/Application') {
  static readonly layer = Layer.effect(CompositionService, make);
}

export type Studio = Effect.Success<typeof make>;
