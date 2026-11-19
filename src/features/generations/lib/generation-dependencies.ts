import { Effect } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { Compositions } from '@/features/drafts/model/ports';
import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { DomainEvents } from '@/shared/model/domain-events';
import { Credentials, Generator, Results } from '@/shared/model/ports';

/**
 * Resolves the services the generation operations share once, when the service layer is built.
 */
export const GENERATION_SERVICES = Effect.gen(function* () {
  return {
    draftAccess: yield* DraftAccess,
    drafts: yield* DraftService,
    events: yield* DomainEvents,
    generationAccess: yield* GenerationAccess,
    generator: yield* Generator,
  };
});

/**
 * Resolves the signed-in user's repositories from the calling request.
 */
export const GENERATION_PORTS = Effect.gen(function* () {
  return {
    compositions: yield* Compositions,
    credentials: yield* Credentials,
    jobs: yield* Generations,
    results: yield* Results,
  };
});

/**
 * The services and request ports the generation operations depend on.
 */
export type GenerationDependencies = Effect.Success<typeof GENERATION_PORTS> & Effect.Success<typeof GENERATION_SERVICES>;

/**
 * Reads the saved BFL key, failing with the given message when none is connected.
 */
export const requireBflKey = Effect.fn('Generations.requireBflKey')(function* (dependencies: GenerationDependencies, message: string) {
  const storedKey = yield* dependencies.credentials.get;

  return yield* domain(() => {
    return requireBflConnection(storedKey, message);
  });
});
