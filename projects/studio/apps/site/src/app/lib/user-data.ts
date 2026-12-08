import { Context, Effect, Stream, Tuple } from 'effect';

import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { ImageNames } from '#src/features/drafts/model/image-names.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { Favorites } from '#src/features/generations/model/favorite-repository.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import { SnapshotCollections } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';
import type { SchemaUpdatingError } from '#src/shared/model/studio-failures.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';

/**
 * The services of the signed-in user's request-scoped repositories, the one list `UserPorts` and `pickUserPorts` derive
 * from.
 */
const USER_PORTS = Tuple.make(Compositions, Credentials, Erasure, Favorites, Generations, GroupMemberships, ImageNames, Images, Results, SnapshotChoices, SnapshotCollections);

/**
 * The signed-in user's request-scoped repositories, which every request provides for its own user.
 */
export type UserPorts = Context.Service.Identifier<(typeof USER_PORTS)[number]>;

/**
 * Narrows a captured context to the user's repositories, so providing it re-provides nothing else of the capturing
 * fiber: not its scope, its parent span or its loggers.
 */
export const pickUserPorts = Context.pick(...USER_PORTS);

/**
 * Opens the repositories of one signed-in user.
 */
interface UserDataOpener {
  readonly open: (userId: UserId) => Effect.Effect<Context.Context<UserPorts>, SchemaUpdatingError>;
}

/**
 * Opens the repositories of a signed-in user on the current request's storage. The composition root provides one
 * per request, bound to that request's Worker bindings; it fails while the database schema is behind the code, and a
 * missing or malformed credential key fails only the credential operations that need it.
 */
export class UserData extends Context.Service<UserData, UserDataOpener>()('@microeinhundert/studio-site/app/lib/user-data/UserData') {}

/**
 * Runs a Studio program as the given signed-in user, on that user's repositories in the current request's storage.
 */
export const asUser = Effect.fn('Studio.asUser')(function* <Value, Failure, Requirements>(
  userId: UserId,
  program: Effect.Effect<Value, Failure, Requirements>,
): Effect.fn.Return<Value, Failure | SchemaUpdatingError, Exclude<Requirements, UserPorts> | UserData> {
  const userData = yield* UserData;
  const ports = yield* userData.open(userId);

  return yield* program.pipe(Effect.provideContext(ports));
});

/**
 * Runs a Studio stream as the given signed-in user: the user's repositories are opened once, when the stream starts,
 * and serve every element it pulls.
 */
export const streamAsUser = <Value, Failure, Requirements>(userId: UserId, stream: Stream.Stream<Value, Failure, Requirements>): Stream.Stream<Value, Failure | SchemaUpdatingError, Exclude<Requirements, UserPorts> | UserData> => {
  return Stream.unwrap(
    UserData.use((userData) => {
      return Effect.map(userData.open(userId), (ports) => {
        return Stream.provideContext(stream, ports);
      });
    }),
  );
};
