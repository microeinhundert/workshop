import { Context, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { studioLayer } from '@/app/studio-layer';
import { CompositionService, type Studio } from '@/app/studio-service';
import { UserData, type UserPorts } from '@/app/user-data';
import { Viewer } from '@/app/views/viewer';
import { ConnectionEvents } from '@/features/connections/model/connection-events';
import { KeyVerification } from '@/features/connections/model/key-verification';
import { Compositions } from '@/features/drafts/model/composition-repository';
import { GenerationEvents } from '@/features/generations/model/generation-events';
import { Generations } from '@/features/generations/model/generation-repository';
import { Generator } from '@/features/generations/model/image-generator';
import { PreviewImages } from '@/features/results/model/preview-renderer';
import { domainEventBus } from '@/shared/lib/domain-event-bus';
import { Attachments } from '@/shared/model/chat-images';
import { Credentials } from '@/shared/model/credential-vault';
import { IdentifierSchema } from '@/shared/model/identity';
import { Images } from '@/shared/model/image-store';
import { Results } from '@/shared/model/result-store';

import { ORIGIN } from './addresses.ts';
import { png } from './images.ts';
import { createPorts, type Ports } from './in-memory-ports.ts';

/**
 * The fixture user's repositories, as the request context of the Worker would provide them.
 */
const userContext = (ports: Ports) => {
  return Context.make(Compositions, ports.compositions).pipe(
    Context.add(Generations, ports.generations),
    Context.add(Images, ports.images),
    Context.add(Results, ports.results),
    Context.add(Credentials, ports.credentials),
  );
};

/**
 * The request services of the fixture user: their repositories, opened for whichever user a request names, and the
 * viewer every inbound adapter derives from the signed-in request.
 */
const requestLayer = (ports: Ports) => {
  return Layer.mergeAll(
    Layer.succeedContext(userContext(ports)),
    Layer.succeed(UserData, {
      open: () => {
        return Effect.succeed(userContext(ports));
      },
    }),
    Layer.succeed(Viewer, { origin: ORIGIN, userId: IdentifierSchema.make('alice') }),
  );
};

/**
 * The Studio layer on the fixture's global adapters, with the domain event buses a test may subscribe to.
 */
const fixtureLayer = (ports: Ports) => {
  return studioLayer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Generator, ports.generator),
        Layer.succeed(KeyVerification, ports.keyVerifier),
        Layer.succeed(Attachments, ports.chatImages),
        Layer.succeed(PreviewImages, ports.previewRenderer),
        Layer.succeed(SecureRandom.SecureRandom, ports.random),
      ),
    ),
    Layer.provideMerge(Layer.mergeAll(domainEventBus(ConnectionEvents), domainEventBus(GenerationEvents))),
  );
};

/**
 * What a test inspects and steers besides the facade: the result bytes the provider delivers, the provider spies
 * and the in-memory ports.
 */
export class ApplicationFixture extends Context.Service<ApplicationFixture, { readonly bytes: Uint8Array; readonly generator: Ports['generator']; readonly ports: Ports }>()(
  'flux-person-compose-studio/tests/helpers/application/ApplicationFixture',
) {}

/**
 * Application-level fixture: the composition use cases wired to fresh in-memory ports, with the fixture user's
 * repositories and viewer provided as the Worker provides them per request. Suites build it per test with
 * `layer(applicationLayer, { buildPerTest: true })`; a test steers the provider through `generator.submit`.
 */
export const applicationLayer = Layer.unwrap(
  Effect.sync(() => {
    const bytes = png();
    const ports = createPorts(bytes);

    return Layer.mergeAll(fixtureLayer(ports), requestLayer(ports), Layer.succeed(ApplicationFixture, { bytes, generator: ports.generator, ports }));
  }),
);

/**
 * A use case bound to the calling test's facade and repositories, so a storage hook or provider stub can run it
 * outside the test's context.
 */
export const detached = <Value, Failure>(run: (app: Studio) => Effect.Effect<Value, Failure, UserPorts>) => {
  return CompositionService.use((app) => {
    return Effect.map(Effect.context<UserPorts>(), (context) => {
      return run(app).pipe(Effect.provideContext(context));
    });
  });
};
