import type { Identifier } from '@studio/shared/model/identifiers.ts';
import { Context, type Effect, Stream } from 'effect';

import type { StudioRequirements } from '#src/app/lib/studio-requirements.ts';
import { asUser, streamAsUser } from '#src/app/lib/user-data.ts';

/**
 * The signed-in user a request runs as and the public origin its links are built on.
 */
interface RequestViewer {
  readonly origin: string;
  readonly userId: Identifier;
}

/**
 * Who asks for a Studio view: the signed-in user it runs as, and the public origin of their request that its links
 * are built on. Every inbound adapter provides it for the request it answers.
 */
export class Viewer extends Context.Service<Viewer, RequestViewer>()('@studio/site/app/views/viewer') {}

/**
 * Runs a Studio program as the viewer's user, on that user's repositories in the current request's storage.
 */
export const asViewer = <Value, Failure>(program: Effect.Effect<Value, Failure, StudioRequirements | Viewer>) => {
  return Viewer.use((viewer) => {
    return asUser(viewer.userId, program);
  });
};

/**
 * Runs a Studio stream as the viewer's user: the user's repositories are opened once, when the stream starts.
 */
export const streamAsViewer = <Value, Failure>(stream: Stream.Stream<Value, Failure, StudioRequirements | Viewer>) => {
  return Stream.unwrap(
    Viewer.useSync((viewer) => {
      return streamAsUser(viewer.userId, stream);
    }),
  );
};
