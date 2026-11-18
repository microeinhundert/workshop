import { Context, type Duration, Effect, Layer } from 'effect';

import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Compositions } from '@/features/drafts/model/ports';
import { BulkService } from '@/features/generations/lib/bulk-service';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationService } from '@/features/generations/lib/generation-service';
import type { Generations } from '@/features/generations/model/ports';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';
import type { CredentialConfigurationError } from '@/shared/model/errors';
import type { GenerationRef } from '@/shared/model/identity';
import type { Credentials, Images, Results } from '@/shared/model/ports';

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
  const poll = Effect.fn('Studio.poll')(function* (ref: GenerationRef, timeout?: Duration.Duration) {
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
  const bulk = yield* BulkService;
  const generations = yield* GenerationService;
  const polling = yield* makeGroupAwarePolling;

  return {
    bulkStatus: bulk.status,
    deleteBulk: bulk.delete,
    deleteGeneration: bulk.deleteItem,
    generate: generations.generate,
    generateBulk: bulk.generate,
    history: generations.history,
    listGenerations: generations.listGenerations,
    poll: polling.poll,
    pollBulk: bulk.poll,
    waitForGeneration: polling.waitForGeneration,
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
    preview: previews.preview,
    result: results.result,
    resultChunk: results.resultChunk,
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

export class CompositionService extends Context.Service<CompositionService, Effect.Success<typeof make>>()('flux-person-compose-studio/app/studio-service/CompositionService') {
  static readonly layer = Layer.effect(CompositionService, make);
}

export type Studio = Effect.Success<typeof make>;

/**
 * The signed-in user's request-scoped repositories, which every request provides for its own user.
 */
export type UserPorts = Compositions | Credentials | Generations | Images | Results;

/**
 * What a program on the Studio facade needs: the facade itself and the repositories of the signed-in user.
 */
export type StudioRequirements = CompositionService | UserPorts;

/**
 * Opens the repositories of a signed-in user on the current request's storage. The composition root provides one
 * per request, bound to that request's Worker bindings; a malformed credential key fails the opening.
 */
export class UserData extends Context.Service<UserData, { readonly open: (userId: string) => Effect.Effect<Context.Context<UserPorts>, CredentialConfigurationError> }>()(
  'flux-person-compose-studio/app/studio-service/UserData',
) {}

/**
 * The application services an inbound request runs on: the global facade and the request's repository opener.
 */
export type RequestServices = CompositionService | UserData;

/**
 * Runs a Studio program as the given signed-in user, on that user's repositories in the current request's storage.
 */
export const asUser = <Value, Failure>(userId: string, program: Effect.Effect<Value, Failure, StudioRequirements>) => {
  return Effect.gen(function* () {
    const userData = yield* UserData;
    const ports = yield* userData.open(userId);

    return yield* program.pipe(Effect.provideContext(ports));
  });
};
