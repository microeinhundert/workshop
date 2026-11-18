import { Context, Effect, Layer } from 'effect';

import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { BulkService } from '@/features/generations/lib/bulk-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Polling use cases that also refresh the generation group a polled member belongs to,
 * so a group page reflects a member's progress without being polled itself.
 */
const makeGroupAwarePolling = Effect.gen(function* () {
  const bulk = yield* BulkService;
  const generations = yield* GenerationService;

  /**
   * Polls the provider once for a generation, then refreshes its group summary.
   */
  const poll = Effect.fn('Studio.poll')(function* (ref: GenerationRef, timeout?: number) {
    const value = yield* generations.poll(ref, timeout);
    yield* bulk.refreshMember(ref);

    return value;
  });

  /**
   * Waits up to the given number of seconds for a generation to settle, then refreshes its group summary.
   */
  const waitForGeneration = Effect.fn('Studio.wait')(function* (ref: GenerationRef, seconds?: number) {
    const value = yield* generations.waitForGeneration(ref, seconds);
    yield* bulk.refreshMember(ref);

    return value;
  });

  return { poll, waitForGeneration };
});

/**
 * Builds the single application facade the inbound adapters talk to, combining the use cases
 * of every feature slice under one flat set of operation names.
 */
const make = Effect.gen(function* () {
  const bulk = yield* BulkService;
  const connection = yield* ConnectionService;
  const drafts = yield* DraftService;
  const followUps = yield* FollowUpService;
  const generations = yield* GenerationService;
  const polling = yield* makeGroupAwarePolling;
  const previews = yield* PreviewService;
  const results = yield* ResultService;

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
    poll: polling.poll,
    pollBulk: bulk.poll,
    preview: previews.preview,
    read: drafts.read,
    removeReference: drafts.removeReference,
    result: results.result,
    resultChunk: results.resultChunk,
    status: drafts.status,
    update: drafts.update,
    waitForGeneration: polling.waitForGeneration,
  };
});

export class CompositionService extends Context.Service<CompositionService, Effect.Success<typeof make>>()('Studio/Application') {
  static readonly layer = Layer.effect(CompositionService, make);
}

export type Studio = Effect.Success<typeof make>;

/**
 * A fully wired layer that provides the Studio facade for one user. Inbound adapters depend on
 * this shape only; the composition root decides how it is built.
 */
export type StudioLayer = Layer.Layer<CompositionService>;
