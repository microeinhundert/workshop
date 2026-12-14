import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { LicenceNotPermitted, SnapshotIdSchema } from '@microeinhundert/studio-image-search';
import { recordedCalls } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES } from '#src/features/snapshots/model/snapshot-choices.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { CC_BY, CC_BY_NC, CC_BY_SA, providerHolds, sceneOf } from '#tests/helpers/snapshot-scenes.ts';

layer(applicationLayer, {
  buildPerTest: true,
})('Attaching a snapshot as a scene', (it) => {
  it.effect('stores the snapshot as the upright JPEG scene of an owned draft and answers the updated draft', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(CC_BY);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const updated = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));
      const scene = yield* Effect.fromNullishOr(updated.scene);
      const stored = yield* Effect.flatMap(ports.images.get(scene.id), Effect.fromOption);
      const bytes = yield* stored.readBytes;

      assert.strictEqual(updated.id, draft.id);
      assert.strictEqual(scene.mime, 'image/jpeg');
      assert.deepStrictEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff]);
      assert.deepStrictEqual(
        Array.map(recordedCalls(ports.snapshotFile), ([target]) => {
          return target.variant;
        }),
        ['original'],
      );
    });
  });

  it.effect('keeps where the scene came from with it: provider, page, creator, licence, credit, share-alike flag and day checked', () => {
    return Effect.gen(function* () {
      yield* providerHolds(CC_BY_SA);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const updated = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      assert.deepStrictEqual(updated.scene?.provenance, {
        attribution: 'Ada Example / Wikimedia Commons',
        checkedOn: '1970-01-01',
        creator: 'Ada Example',
        licence: CC_BY_SA.licence,
        provider: 'commons',
        shareAlike: true,
        snapshotId: SnapshotIdSchema.make('commons:1'),
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Photo_1.jpg',
        variant: 'original',
      });
    });
  });

  it.effect('fails an unknown snapshot with an error that names its ID', () => {
    return Effect.gen(function* () {
      const { ports } = yield* ApplicationFixture;
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:999')));

      assert.strictEqual(failure._tag, 'NotFoundError');
      assert.include(failure.message, 'commons:999');
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('fails a malformed ID with an error that names it, before asking any provider', () => {
    return Effect.gen(function* () {
      const { ports } = yield* ApplicationFixture;
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'photo-17')));

      assert.strictEqual(failure._tag, 'ValidationError');
      assert.include(failure.message, '"photo-17"');
      assert.lengthOf(recordedCalls(ports.snapshotDetail), 0);
    });
  });

  it.effect('refuses a draft the user does not own before asking any provider', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(CC_BY);
      const studio = yield* StudioService;

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(DraftIdSchema.make('other-draft'), 'commons:1')));

      assert.strictEqual(failure._tag, 'NotFoundError');
      assert.lengthOf(recordedCalls(ports.snapshotDetail), 0);
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('refuses a licence that fails the licence mode before fetching any file', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(CC_BY_NC);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      const failure = yield* Effect.flip(studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1')));

      assert.instanceOf(failure, SnapshotDownloadRefusedError);
      deepStrictEqual(failure.reason, LicenceNotPermitted.make());
      assert.include(failure.message, 'commons:1 cannot be used');
      assert.lengthOf(recordedCalls(ports.snapshotFile), 0);
    });
  });

  it.effect('accepts the same licence once the person saved the noncommercial licence mode', () => {
    return Effect.gen(function* () {
      const ports = yield* providerHolds(CC_BY_NC);
      const studio = yield* StudioService;
      const draft = yield* studio.create();

      yield* studio.saveSnapshotPreferences({
        ...DEFAULT_SNAPSHOT_PREFERENCES,
        licenceMode: 'noncommercial',
      });

      const updated = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      assert.strictEqual(updated.scene?.provenance?.licence.kind, 'cc-by-nc');
      assert.lengthOf(recordedCalls(ports.snapshotFile), 1);
    });
  });

  it.effect('drops the provenance when the scene is replaced by an image from elsewhere, and keeps it when another image is attached', () => {
    return Effect.gen(function* () {
      yield* providerHolds(CC_BY);
      const studio = yield* StudioService;
      const draft = yield* studio.create();
      const attached = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      const withPerson = yield* studio.attachImage({
        draftId: draft.id,
        file: {},
        purpose: '',
        role: 'person',
      });

      const replaced = yield* studio.attachImage({
        draftId: draft.id,
        file: {},
        purpose: '',
        role: 'scene',
      });

      assert.isDefined(attached.scene?.provenance);
      assert.deepStrictEqual(withPerson.scene?.provenance, attached.scene?.provenance);
      assert.isUndefined(replaced.scene?.provenance);
      assert.isUndefined(replaced.sceneCredit);
    });
  });

  it.effect('replaces the provenance with that of the snapshot attached next', () => {
    return Effect.gen(function* () {
      yield* providerHolds(CC_BY);
      const studio = yield* StudioService;
      const draft = yield* studio.create();
      yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));
      yield* providerHolds(CC_BY_SA);

      const replaced = yield* studio.attachSnapshotScene(sceneOf(draft.id, 'commons:1'));

      assert.strictEqual(replaced.scene?.provenance?.licence.kind, 'cc-by-sa');
    });
  });
});
