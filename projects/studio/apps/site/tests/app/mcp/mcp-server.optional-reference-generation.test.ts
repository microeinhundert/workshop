import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect } from 'effect';

import { LayoutElementIdSchema } from '#src/features/drafts/model/layout-element-id.ts';
import { generationPath } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { removeStored } from '#tests/helpers/bucket.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { storedFormOf } from '#tests/helpers/image-inspection.ts';
import { completed, freshVersion, prepared, referencePurposes, upload } from '#tests/helpers/reference-scenarios.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { imageKey } from '#tests/helpers/storage-keys.ts';
import { hasStoredGeneration } from '#tests/helpers/stored-records.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Optional references in generation and versioning', () => {
  it.effect('sends scene, identity, then optional references in saved order', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      yield* fixture.attachReference(draft.id, {
        fileRole: 'accessory',
        key: 'shoes',
        purpose: 'Use these shoes',
      });
      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        prompt: `${CAPTION} Outfit from <ref_image_2>; shoes from <ref_image_3>.`,
      });

      yield* fixture.tool('compose_generate', ref);

      const sent = yield* submission(fixture, 'last');

      const stored = yield* Effect.forEach([fixture.images.scene, fixture.images.person, fixture.images.outfit, fixture.images.accessory], storedFormOf, {
        concurrency: 1,
      });

      assert.deepStrictEqual(sent.images, stored);
    });
  });

  it.effect('explains the named optional reference in the assembled prompt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* prepared;

      yield* fixture.tool('compose_generate', ref);

      const sent = yield* submission(fixture, 'last');
      assert.match(sent.prompt, /Use <ref_image_2> \(image 3\) for outfit: Use the clothing cut and fabric/u);
    });
  });

  it.effect('accepts a measured source box from an attached outfit image', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;

      const rows = [
        {
          ...layout()[0],
          from: 'ref_image_2',
        },
      ];

      yield* fixture.tool('compose_update', {
        boxes: rows,
        draftId: draft.id,
      });

      yield* fixture.tool('compose_generate', ref);

      const sent = yield* submission(fixture, 'last');
      assert.deepStrictEqual(sent.bounding_boxes, [
        {
          desc: 'The reference person wearing a blue jacket',
          from: 'ref_image_2',
          id: LayoutElementIdSchema.make('person_1'),
          sourceBox: [0.05, 0.1, 0.95, 0.9],
          targetBox: [0.1, 0.3, 0.9, 0.7],
        },
      ]);
    });
  });

  it.effect('rejects a box that names an unattached reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const failure = yield* fixture.toolError('compose_update', {
        boxes: [
          {
            ...layout()[0],
            from: 'ref_image_3',
          },
        ],
        draftId: draft.id,
      });

      assert.strictEqual(failure.message, 'Box references must match an attached image in the draft referenceMap');
    });
  });

  it.effect('shows optional-reference contributions in the version detail prompt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed;

      const response = yield* fixture.get(generationPath('results', ref));

      const page = yield* responseText(response);
      assert.match(page, /for outfit: Use the clothing cut and fabric/u);
    });
  });

  it.effect('rejects an optional reference with undersized dimensions', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      fixture.replaceImage(
        'outfit',
        png({
          width: 128,
        }),
      );

      const failure = yield* fixture.toolError('compose_attach_image', upload(draft.id));

      assert.strictEqual(failure.message, 'Images must be at least 256×256 and at most 16 megapixels');
    });
  });

  it.effect('starts a fresh-version draft from the generation’s optional reference snapshots', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      yield* context.fixture.attachReference(context.draft.id, {
        fileRole: 'accessory',
        key: 'outfit',
        purpose: 'A replacement outfit',
      });

      const child = yield* freshVersion(context);

      assert.deepStrictEqual(referencePurposes(child), [['outfit', 'Use the clothing cut and fabric']]);
    });
  });

  it.effect('sends snapshotted outfit bytes in a fresh-version generation', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      const child = yield* freshVersion(context);
      yield* context.fixture.tool('compose_update', {
        draftId: child.id,
        prompt: `${CAPTION} Use the outfit in <ref_image_2> with a new pose.`,
      });

      yield* context.fixture.tool('compose_generate', {
        draftId: child.id,
        requestId: 'fresh-outfit',
      });

      const sent = yield* submission(context.fixture, 'last');
      const outfit = yield* storedFormOf(context.fixture.images.outfit);

      assertSome(Array.get(sent.images, 2), outfit);
    });
  });

  it.effect('does not claim a paid request when a stored optional image is missing', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      const outfit = yield* firstOf(read.references);
      yield* removeStored(fixture.bucket, imageKey(outfit.id));

      yield* fixture.call('compose_generate', ref);

      const isStored = yield* hasStoredGeneration(fixture, ref);

      assert.isFalse(isStored);
    });
  });

  it.effect('sends only the scene and person for a draft without optional references', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.submitted;

      const sent = yield* submission(fixture, 'last');
      assert.lengthOf(sent.images, 2);
    });
  });
});
