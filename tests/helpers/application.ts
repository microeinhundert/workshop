import { Context, Effect, Layer } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { RpcCaller } from '@/app/rpc/rpc-handlers';
import { studioLayer } from '@/app/studio-layer';
import { CompositionService, UserData } from '@/app/studio-service';
import { Compositions } from '@/features/drafts/model/ports';
import { Generations } from '@/features/generations/model/ports';
import { PreviewImages } from '@/features/results/model/ports';
import { domainEventBus } from '@/shared/lib/domain-event-bus';
import { IdentifierSchema } from '@/shared/model/identity';
import { Attachments, Credentials, Generator, Images, Results } from '@/shared/model/ports';

import { generationRef, ORIGIN } from './addresses.ts';
import { CAPTION, layout, png } from './images.ts';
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
 * RPC caller the Worker derives from the signed-in request.
 */
const requestLayer = (ports: Ports) => {
  return Layer.mergeAll(
    Layer.succeedContext(userContext(ports)),
    Layer.succeed(UserData, {
      open: () => {
        return Effect.succeed(userContext(ports));
      },
    }),
    Layer.succeed(RpcCaller, { origin: ORIGIN, userId: IdentifierSchema.make('alice') }),
  );
};

/**
 * The Studio layer on the fixture's global adapters, with the domain event bus a test may subscribe to.
 */
const fixtureLayer = (ports: Ports) => {
  return studioLayer.pipe(
    Layer.provide(
      Layer.mergeAll(Layer.succeed(Generator, ports.generator), Layer.succeed(Attachments, ports.chatImages), Layer.succeed(PreviewImages, ports.previewRenderer), Layer.succeed(SecureRandom.SecureRandom, ports.random)),
    ),
    Layer.provideMerge(domainEventBus),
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
 * repositories and RPC caller provided as the Worker provides them per request. Suites build it per test with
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
 * Creates a draft with both references and a layout, ready to generate.
 */
export const prepared = Effect.gen(function* () {
  const app = yield* CompositionService;
  const draft = yield* app.create();

  yield* Effect.forEach(
    ['scene', 'person'] as const,
    (role) => {
      return app.attachImage(draft.id, { file: {}, role });
    },
    { concurrency: 1, discard: true },
  );

  yield* app.update(draft.id, { boxes: layout(), prompt: CAPTION });

  return { app, draft, ref: generationRef(draft.id, 'request-1') };
});

/**
 * Prepares a draft and polls its first generation to a stored result.
 */
export const completed = Effect.gen(function* () {
  const setup = yield* prepared;
  yield* setup.app.generate(setup.ref);
  yield* setup.app.poll(setup.ref);

  return setup;
});
