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
  const drafts = yield* DraftService,
    generations = yield* GenerationService,
    bulk = yield* BulkService;
  const results = yield* ResultService,
    previews = yield* PreviewService,
    connection = yield* ConnectionService;
  return {
    status: drafts.status,
    create: drafts.create,
    read: drafts.read,
    attachImage: drafts.attachImage,
    removeReference: drafts.removeReference,
    update: drafts.update,
    edit: followUps.edit,
    history: generations.history,
    listGenerations: generations.listGenerations,
    deleteGeneration: bulk.deleteItem,
    generate: generations.generate,
    generateBulk: bulk.generate,
    bulkStatus: bulk.status,
    pollBulk: bulk.poll,
    deleteBulk: bulk.delete,
    result: results.result,
    resultChunk: results.resultChunk,
    download: results.download,
    preview: previews.preview,
    image: previews.image,
    connect: connection.connect,
    disconnect: connection.disconnect,
    poll: Effect.fn('Studio.poll')(function* (ref: GenerationRef, timeout?: number) {
      const value = yield* generations.poll(ref, timeout);
      yield* bulk.refreshMember(ref);
      return value;
    }),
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
