import { Context, Effect, Stream } from 'effect';

import type { Credentials } from '@/features/connections/model/credential-vault';
import type { Compositions } from '@/features/drafts/model/composition-repository';
import type { Images } from '@/features/drafts/model/image-store';
import type { Generations } from '@/features/generations/model/generation-repository';
import type { Results } from '@/shared/model/result-store';

/**
 * The signed-in user's request-scoped repositories, which every request provides for its own user.
 */
export type UserPorts = Compositions | Credentials | Generations | Images | Results;

/**
 * Opens the repositories of a signed-in user on the current request's storage. The composition root provides one
 * per request, bound to that request's Worker bindings; a missing or malformed credential key fails only the
 * credential operations that need it.
 */
export class UserData extends Context.Service<UserData, { readonly open: (userId: string) => Effect.Effect<Context.Context<UserPorts>> }>()('flux-person-compose-studio/app/lib/user-data/UserData') {}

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
