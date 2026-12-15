import { SnapshotProviders } from '@microeinhundert/studio-image-search';
import { MemoryProviderBlocks } from '@microeinhundert/studio-image-search/server';
import { png } from '@microeinhundert/test-kit/images';
import { Clock, Context, Effect, Layer } from 'effect';
import { Digest, SecureRandom } from 'effect/crypto';

import { type Studio, StudioService } from '#src/app/lib/studio-service.ts';
import { pickUserPorts, UserData, type UserPorts } from '#src/app/lib/user-data.ts';
import { studioLayer } from '#src/app/studio-layer.ts';
import { Viewer } from '#src/app/views/viewer.ts';
import { ConnectionEvents, ConnectionEventSchema } from '#src/features/connections/model/connection-events.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { KeyVerification } from '#src/features/connections/model/key-verification.ts';
import { BoundedReferencePreview } from '#src/features/drafts/api/bounded-reference-preview.ts';
import { UprightJpegNormalizer } from '#src/features/drafts/api/upright-jpeg-normalizer.ts';
import { Attachments } from '#src/features/drafts/model/chat-images.ts';
import { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { ImageNames } from '#src/features/drafts/model/image-names.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { Favorites } from '#src/features/generations/model/favorite-repository.ts';
import { GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { Generator } from '#src/features/generations/model/image-generator.ts';
import { SceneFaceMask } from '#src/features/generations/model/scene-face-mask.ts';
import { PreviewImages } from '#src/features/results/model/preview-renderer.ts';
import { SnapshotChoices } from '#src/features/snapshots/model/snapshot-choice-repository.ts';
import { SnapshotCollections } from '#src/features/snapshots/model/snapshot-collection-repository.ts';
import { SnapshotFiles } from '#src/features/snapshots/model/snapshot-files.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { loggedDomainEvents } from '#src/shared/lib/domain-event-bus.ts';
import { UserIdSchema } from '#src/shared/model/identifiers.ts';
import { Results } from '#src/shared/model/result-store.ts';
import { Erasure } from '#src/shared/model/user-erasure.ts';
import { ORIGIN } from '#tests/helpers/addresses.ts';
import { createPorts, type Ports, type ScriptedGenerator } from '#tests/helpers/in-memory-ports.ts';
import { migratedDatabase } from '#tests/helpers/memory-database.ts';

/**
 * The fixture user's repositories, as the request context of the Worker would provide them.
 */
const userContext = (ports: Ports) => {
  return Context.make(Compositions, ports.compositions).pipe(
    Context.add(Erasure, ports.erasure),
    Context.add(Favorites, ports.favorites),
    Context.add(Generations, ports.generations),
    Context.add(GroupMemberships, ports.groupMemberships),
    Context.add(ImageNames, ports.imageNames),
    Context.add(Images, ports.images),
    Context.add(Results, ports.results),
    Context.add(SnapshotChoices, ports.snapshotChoices),
    Context.add(SnapshotCollections, ports.snapshotCollections),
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
    Layer.succeed(
      Viewer,
      Viewer.of({
        origin: ORIGIN,
        userId: UserIdSchema.make('alice'),
      }),
    ),
  );
};

/**
 * The snapshot file source as the fixture scripts it.
 */
const snapshotFiles = (ports: Ports) => {
  return Layer.succeed(
    SnapshotFiles,
    SnapshotFiles.of({
      download: ports.snapshotFile.run,
      read: ports.snapshotRead.run,
    }),
  );
};

/**
 * The fixture's scripted provider and image adapters, as the deployed application wires its real ones.
 */
const imageAdapters = (ports: Ports) => {
  return Layer.mergeAll(
    Layer.succeed(
      Generator,
      Generator.of({
        download: ports.generator.download.run,
        poll: ports.generator.poll.run,
        submit: ports.generator.submit.run,
      }),
    ),
    Layer.succeed(Attachments, ports.chatImages),
    Layer.merge(UprightJpegNormalizer.layerNoDeps, BoundedReferencePreview.layerNoDeps).pipe(Layer.provide(CodecPermit.layer)),
    Layer.succeed(
      SceneFaceMask,
      SceneFaceMask.of({
        blur: ports.faceMask.blur.run,
      }),
    ),
    Layer.succeed(
      PreviewImages,
      PreviewImages.of({
        inspect: ports.previewRenderer.inspect.run,
        render: ports.previewRenderer.render.run,
      }),
    ),
  );
};

/**
 * The snapshot provider as the fixture scripts it.
 */
const snapshotProvider = (ports: Ports) => {
  return Layer.succeed(
    SnapshotProviders,
    SnapshotProviders.of({
      providers: [
        {
          detail: ports.snapshotDetail.run,
          name: 'commons',
          search: ports.snapshotSearch.run,
        },
      ],
    }),
  );
};

/**
 * The Studio layer on the fixture's global adapters, with the domain event buses a test may subscribe to.
 */
const fixtureLayer = (ports: Ports) => {
  return studioLayer.pipe(
    Layer.provide(
      Layer.mergeAll(imageAdapters(ports), snapshotProvider(ports), snapshotFiles(ports), MemoryProviderBlocks.layer, Layer.succeed(KeyVerification, ports.keyVerifier), Layer.succeed(SecureRandom.SecureRandom, ports.random), Digest.layerWebCrypto),
    ),
    Layer.provideMerge(Layer.mergeAll(loggedDomainEvents(ConnectionEvents, ConnectionEventSchema), loggedDomainEvents(GenerationEvents, GenerationEventSchema))),
  );
};

/**
 * The result bytes, the scripted provider and the in-memory ports of one fixture.
 */
interface FixtureControls {
  readonly bytes: Uint8Array;
  readonly generator: ScriptedGenerator;
  readonly ports: Ports;
}

/**
 * What a test inspects and steers besides the facade: the result bytes the provider delivers, the provider's scripted
 * operations and the in-memory ports.
 */
export class ApplicationFixture extends Context.Service<ApplicationFixture, FixtureControls>()('@microeinhundert/studio-site/tests/helpers/application-fixture/ApplicationFixture') {}

/**
 * Application-level fixture whose references and results are `bytes`: the composition use cases wired to fresh
 * in-memory ports and a fresh migrated database, with the fixture user's repositories and viewer provided as the Worker
 * provides them per request. Suites build it per test with `layer(applicationLayerOf(bytes), { buildPerTest: true })`;
 * a test scripts the provider through `generator.submit`.
 */
export const applicationLayerOf = (bytes: Uint8Array<ArrayBuffer>) => {
  return Layer.unwrap(
    Effect.gen(function* () {
      const database = yield* migratedDatabase;
      const ports = createPorts(bytes, database);

      return Layer.mergeAll(
        fixtureLayer(ports),
        requestLayer(ports),
        Layer.succeed(
          ApplicationFixture,
          ApplicationFixture.of({
            bytes,
            generator: ports.generator,
            ports,
          }),
        ),
      );
    }),
  );
};

/**
 * The application-level fixture on the test kit's default image, which every suite uses unless the size of its images
 * costs it time it has no use for.
 */
export const applicationLayer = applicationLayerOf(png());

/**
 * A use case bound to the calling test's facade, repositories and clock, so a storage hook or provider stub can run it
 * outside the test's context. It runs on the clock the test has where `detached` is called, whatever clock the hook
 * that runs it has (an advancing clock a wait provides, say), so a timeout inside it counts the test's time.
 */
export const detached = <Value, Failure>(run: (app: Studio) => Effect.Effect<Value, Failure, UserPorts>) => {
  return StudioService.use((studio) => {
    return Effect.clockWith((clock) => {
      return Effect.context<UserPorts>().pipe(
        Effect.map((captured) => {
          return run(studio).pipe(Effect.provideContext(pickUserPorts(captured)), Effect.provideService(Clock.Clock, clock));
        }),
      );
    });
  });
};
