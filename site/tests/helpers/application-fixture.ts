import { Context, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { ORIGIN } from '#tests/helpers/addresses.ts';
import { createPorts, type Ports } from '#tests/helpers/in-memory-ports.ts';
import { png } from '#tests/helpers/png-images.ts';
import { type Studio, StudioService } from '@/app/lib/studio-service';
import { UserData, type UserPorts } from '@/app/lib/user-data';
import { studioLayer } from '@/app/studio-layer';
import { Viewer } from '@/app/views/viewer';
import { ConnectionEvents } from '@/features/connections/model/connection-events';
import { Credentials } from '@/features/connections/model/credential-vault';
import { KeyVerification } from '@/features/connections/model/key-verification';
import { Attachments } from '@/features/drafts/model/chat-images';
import { Compositions } from '@/features/drafts/model/composition-repository';
import { Images } from '@/features/drafts/model/image-store';
import { GenerationEvents } from '@/features/generations/model/generation-events';
import { Generations } from '@/features/generations/model/generation-repository';
import { Generator } from '@/features/generations/model/image-generator';
import { PreviewImages } from '@/features/results/model/preview-renderer';
import { domainEventBus } from '@/shared/lib/domain-event-bus';
import { IdentifierSchema } from '@/shared/model/identifiers';
import { Results } from '@/shared/model/result-store';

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
    Layer.succeed(
      UserData,
      UserData.of({
        open: () => {
          return Effect.succeed(userContext(ports));
        },
      }),
    ),
    Layer.succeed(Viewer, Viewer.of({ origin: ORIGIN, userId: IdentifierSchema.make('alice') })),
  );
};

/**
 * The Studio layer on the fixture's global adapters, with the domain event buses a test may subscribe to.
 */
const fixtureLayer = (ports: Ports) => {
  return studioLayer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(Generator, Generator.of({ download: ports.generator.download.run, poll: ports.generator.poll.run, submit: ports.generator.submit.run })),
        Layer.succeed(KeyVerification, ports.keyVerifier),
        Layer.succeed(Attachments, ports.chatImages),
        Layer.succeed(PreviewImages, PreviewImages.of({ inspect: ports.previewRenderer.inspect.run, render: ports.previewRenderer.render.run })),
        Layer.succeed(SecureRandom.SecureRandom, ports.random),
      ),
    ),
    Layer.provideMerge(Layer.mergeAll(domainEventBus(ConnectionEvents), domainEventBus(GenerationEvents))),
  );
};

/**
 * What a test inspects and steers besides the facade: the result bytes the provider delivers, the provider's scripted
 * operations and the in-memory ports.
 */
export class ApplicationFixture extends Context.Service<ApplicationFixture, { readonly bytes: Uint8Array; readonly generator: Ports['generator']; readonly ports: Ports }>()(
  'flux-person-compose-studio/tests/helpers/application-fixture/ApplicationFixture',
) {}

/**
 * Application-level fixture: the composition use cases wired to fresh in-memory ports, with the fixture user's
 * repositories and viewer provided as the Worker provides them per request. Suites build it per test with
 * `layer(applicationLayer, { buildPerTest: true })`; a test scripts the provider through `generator.submit`.
 */
export const applicationLayer = Layer.unwrap(
  Effect.sync(() => {
    const bytes = png();
    const ports = createPorts(bytes);

    return Layer.mergeAll(fixtureLayer(ports), requestLayer(ports), Layer.succeed(ApplicationFixture, ApplicationFixture.of({ bytes, generator: ports.generator, ports })));
  }),
);

/**
 * A use case bound to the calling test's facade and repositories, so a storage hook or provider stub can run it
 * outside the test's context.
 */
export const detached = <Value, Failure>(run: (app: Studio) => Effect.Effect<Value, Failure, UserPorts>) => {
  return StudioService.use((app) => {
    return Effect.map(Effect.context<UserPorts>(), (context) => {
      return run(app).pipe(Effect.provideContext(context));
    });
  });
};
