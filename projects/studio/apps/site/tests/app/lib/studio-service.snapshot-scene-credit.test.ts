import { assert, layer } from '@effect/vitest';
import { Deferred, Effect, Fiber, Number, Option, Ref, Stream } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { Images } from '#src/features/drafts/model/image-store.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { CC_BY, CC_BY_SA, completedFrom, providerDelivers, providerHolds, sceneOf } from '#tests/helpers/snapshot-scenes.ts';

layer(applicationLayer, {
  buildPerTest: true,
})('The credit of a snapshot scene', (it) => {
  it.effect('shows the attribution in the draft view, and the share-alike warning only for a share-alike scene', () => {
    return Effect.gen(function* () {
      yield* providerHolds(CC_BY);
      const studio = yield* StudioService;
      const draft = yield* studio.create();
      const plain = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));
      yield* providerHolds(CC_BY_SA);
      yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      const shareAlike = yield* studio.read({
        draftId: draft.id,
      });

      assert.deepStrictEqual(plain.sceneCredit, {
        attribution: 'Ada Example / Wikimedia Commons',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg',
      });
      assert.include(shareAlike.sceneCredit?.warning, 'share-alike obligations');
    });
  });

  it.effect('shows the attribution on the result page and in the result descriptor and download of a generation made from it', () => {
    return Effect.gen(function* () {
      yield* providerHolds(CC_BY_SA);
      const studio = yield* StudioService;
      const draft = yield* studio.create();
      yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));
      const ref = yield* completedFrom(studio, draft.id);

      const info = yield* studio.resultInfo(ref);
      const result = yield* studio.result(ref);
      const download = yield* studio.download(ref);

      assert.strictEqual(info.sceneCredit?.attribution, 'Ada Example / Wikimedia Commons');
      assert.include(info.sceneCredit?.warning, 'share-alike obligations');
      assert.deepStrictEqual(result.sceneCredit, info.sceneCredit);
      assert.deepStrictEqual(download.sceneCredit, info.sceneCredit);
    });
  });

  it.effect('shows no credit for a generation whose scene came from elsewhere', () => {
    return Effect.gen(function* () {
      const studio = yield* StudioService;
      const draft = yield* studio.create();
      yield* studio.attachImage({
        draftId: draft.id,
        file: {},
        purpose: '',
        role: 'scene',
      });
      const ref = yield* completedFrom(studio, draft.id);

      const info = yield* studio.resultInfo(ref);

      assert.isUndefined(info.sceneCredit);
    });
  });

  it.effect('stores nothing and places no scene when the request is interrupted while the original is still downloading', () => {
    return Effect.gen(function* () {
      const reached = yield* Deferred.make<void>();
      const puts = yield* Ref.make(0);
      const { ports } = yield* ApplicationFixture;

      const released = yield* Ref.make(false);

      const stalledBody = Deferred.succeed(reached, undefined).pipe(Effect.andThen(Effect.never), Stream.fromEffect, Stream.ensuring(Ref.set(released, true)));

      yield* providerDelivers(CC_BY, stalledBody, Option.none());
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const countingImages = Images.of({
        ...ports.images,
        put: (id, image) => {
          return Ref.update(puts, Number.increment).pipe(Effect.andThen(ports.images.put(id, image)));
        },
      });

      const attach = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')).pipe(Effect.provideService(Images, countingImages), Effect.forkChild);
      yield* Deferred.await(reached);
      yield* Fiber.interrupt(attach);

      const saved = yield* studio.read({
        draftId: draft.id,
      });

      const stored = yield* Ref.get(puts);

      const isReleased = yield* Ref.get(released);

      assert.strictEqual(stored, 0);
      assert.isTrue(isReleased);
      assert.isUndefined(saved.scene);
    });
  });

  it.effect('finishes storing and placing the scene when the request is interrupted once storing has started', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(CC_BY);
      const studio = yield* StudioService;
      const draft = yield* studio.create();
      const reached = yield* Deferred.make<void>();
      const released = yield* Deferred.make<void>();

      const pausedImages = Images.of({
        ...ports.images,
        put: (id, image) => {
          return Deferred.succeed(reached, undefined).pipe(Effect.andThen(Deferred.await(released)), Effect.andThen(ports.images.put(id, image)));
        },
      });

      const attach = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')).pipe(Effect.provideService(Images, pausedImages), Effect.forkChild);
      yield* Deferred.await(reached);

      const interruption = yield* Effect.forkChild(Fiber.interrupt(attach), {
        startImmediately: true,
      });

      yield* Deferred.succeed(released, undefined);
      yield* Fiber.join(interruption);

      const saved = yield* studio.read({
        draftId: draft.id,
      });

      assert.strictEqual(saved.scene?.provenance?.snapshotId, 'commons:1');
      assert.strictEqual(saved.images.scene?.mime, 'image/jpeg');
    });
  });
});
