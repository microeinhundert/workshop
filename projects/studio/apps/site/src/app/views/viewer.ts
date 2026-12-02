import { Context, type Effect, type Scope, Stream } from 'effect';

import type { StudioRequirements } from '#src/app/lib/studio-requirements.ts';
import { asUser, streamAsUser } from '#src/app/lib/user-data.ts';
import { studioLinks } from '#src/app/views/studio-links.ts';
import type { UserId } from '#src/shared/model/identifiers.ts';

/**
 * The signed-in user a request runs as and the public origin its links are built on.
 */
interface RequestViewer {
  readonly origin: string;
  readonly userId: UserId;
}

/**
 * Who asks for a Studio view: the signed-in user it runs as, and the public origin of their request that its links
 * are built on. Every inbound adapter provides it for the request it answers.
 */
export class Viewer extends Context.Service<Viewer, RequestViewer>()('@microeinhundert/studio-site/app/views/viewer') {}

/**
 * The links of the Studio on the viewer's origin, which every view the viewer receives is linked with.
 */
export const viewerLinks = Viewer.useSync((viewer) => {
  return studioLinks(viewer.origin);
});

/**
 * Runs a Studio program as the viewer's user, on that user's repositories in the current request's storage.
 */
export const asViewer = <Value, Failure>(program: Effect.Effect<Value, Failure, StudioRequirements | Viewer>) => {
  return Viewer.use((viewer) => {
    return asUser(viewer.userId, program);
  });
};

/**
 * Runs a Studio program as the viewer's user like {@link asViewer}, for a program that also needs the request's scope,
 * which a streamed response body holds open.
 */
export const asViewerInScope = <Value, Failure>(program: Effect.Effect<Value, Failure, Scope.Scope | StudioRequirements | Viewer>) => {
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
