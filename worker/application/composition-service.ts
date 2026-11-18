import { Context, Effect, Layer } from 'effect';
import { DraftService } from './draft-service.ts';
import { GenerationService } from './generation-service.ts';
import { BulkService } from './bulk-service.ts';
import { ResultService } from './result-service.ts';
import { PreviewService } from './preview-service.ts';
import { ConnectionService } from './connection-service.ts';
import type { GenerationRef } from '../domain/identity.ts';

const make = Effect.gen(function* () {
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
    edit: drafts.edit,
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
    waitForGeneration: Effect.fn('Studio.wait')(function* (
      ref: GenerationRef,
      seconds = 0,
    ) {
      const value = yield* generations.waitForGeneration(ref, seconds);
      yield* bulk.refreshMember(ref);
      return value;
    }),
  };
});
export class CompositionService extends Context.Service<
  CompositionService,
  Effect.Success<typeof make>
>()('Studio/Application') {
  static readonly layer = Layer.effect(CompositionService, make);
}
export type Studio = Effect.Success<typeof make>;
