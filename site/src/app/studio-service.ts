import { Context, Effect, Layer, Stream } from 'effect';

import { ConnectionService } from '@/features/connections/lib/connection-service';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Compositions } from '@/features/drafts/model/composition-repository';
import { FollowUpService } from '@/features/generations/lib/follow-up-service';
import { GenerationService } from '@/features/generations/lib/generation-service';
import type { Generations } from '@/features/generations/model/generation-repository';
import { PreviewService } from '@/features/results/lib/preview-service';
import { ResultService } from '@/features/results/lib/result-service';
import type { Credentials } from '@/shared/model/credential-vault';
import type { Images } from '@/shared/model/image-store';
import type { Results } from '@/shared/model/result-store';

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
 * per request, bound to that request's Worker bindings; a missing or malformed credential key fails only the
 * credential operations that need it.
 */
export class UserData extends Context.Service<UserData, { readonly open: (userId: string) => Effect.Effect<Context.Context<UserPorts>> }>()('flux-person-compose-studio/app/studio-service/UserData') {}

/**
 * The application services an inbound request runs on: the global facade and the request's repository opener.
 */
export type RequestServices = CompositionService | UserData;

/**
 * Runs a Studio program as the given signed-in user, on that user's repositories in the current request's storage.
 */
export const asUser = Effect.fn('Studio.asUser')(function* <Value, Failure, Requirements>(
  userId: string,
  program: Effect.Effect<Value, Failure, Requirements>,
): Effect.fn.Return<Value, Failure, Exclude<Requirements, UserPorts> | UserData> {
  const userData = yield* UserData;
  const ports = yield* userData.open(userId);

  return yield* program.pipe(Effect.provideContext(ports));
});

/**
 * Runs a Studio stream as the given signed-in user: the user's repositories are opened once, when the stream starts,
 * and serve every element it pulls.
 */
export const streamAsUser = <Value, Failure, Requirements>(userId: string, stream: Stream.Stream<Value, Failure, Requirements>): Stream.Stream<Value, Failure, Exclude<Requirements, UserPorts> | UserData> => {
  return Stream.unwrap(
    UserData.use((userData) => {
      return Effect.map(userData.open(userId), (ports) => {
        return Stream.provideContext(stream, ports);
      });
    }),
  );
};
