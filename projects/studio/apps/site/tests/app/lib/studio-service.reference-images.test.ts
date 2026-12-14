import { assert, layer } from '@effect/vitest';
import { forgetCalls, recordedCalls } from '@microeinhundert/test-kit';
import { png } from '@microeinhundert/test-kit/images';
import { Array, Effect, pipe, Record, String, Struct } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { PreviewRequest } from '#src/features/results/model/preview-spec.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import type { DraftId, GenerationRef } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { layout } from '#tests/helpers/draft-inputs.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';

/**
 * A request for the 640-pixel tile preview the details show a reference at.
 */
const TILE_640: PreviewRequest = {
  version: PREVIEW_VERSION,
  view: 'tile',
  width: 640,
};

/**
 * Bytes of a scene that differ from every other image of the fixture.
 */
const SCENE_BYTES = png({
  height: 300,
  width: 400,
});

/**
 * The address of the reference with the given number of a generation.
 */
const referenceOf = (ref: GenerationRef, imageNumber: number) => {
  return {
    ...ref,
    imageNumber,
  };
};

/**
 * Replaces the stored bytes of the draft's current scene, as if that scene had been uploaded with them.
 */
const storeScene = Effect.fn('storeScene')(function* (app: Studio, draftId: DraftId) {
  const applicationFixture = yield* ApplicationFixture;

  const read = yield* app.read({
    draftId,
  });

  const scene = yield* Effect.fromOption(Record.get(read.images, 'scene'));
  yield* applicationFixture.ports.images.put(scene.id, {
    data: SCENE_BYTES,
    mime: 'image/png',
  });
});

/**
 * How many previews the renderer rendered.
 */
const renders = ApplicationFixture.useSync((applicationFixture) => {
  return recordedCalls(applicationFixture.ports.previewRenderer.render).length;
});

layer(applicationLayer, {
  buildPerTest: true,
})('Reference images of a generation', (it) => {
  it.effect('describes the scene and person a generation was submitted with', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const info = yield* app.resultInfo(ref);

      assert.deepStrictEqual(info.references, [
        {
          imageNumber: 1,
          key: 'scene',
          role: 'scene',
          tag: 'ref_image_0',
        },
        {
          imageNumber: 2,
          key: 'person',
          role: 'person',
          tag: 'ref_image_1',
        },
      ]);
    });
  });

  it.effect('describes the layout rows apart from the prompt they were submitted in', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const info = yield* app.resultInfo(ref);

      const rows = Array.map(layout(), (row) => {
        return Struct.pick(row, ['desc', 'from', 'id', 'srcBbox', 'tgtBbox']);
      });

      assert.deepStrictEqual(info.layout, rows);
      assert.isFalse(pipe(info.prompt.text, String.includes('"tgt_bbox"')));
    });
  });

  it.effect('downloads a reference image byte for byte', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      yield* storeScene(app, draft.id);
      yield* app.generate(ref);
      yield* checkGeneration(app, ref);

      const original = yield* app.referenceDownload(referenceOf(ref, 1));

      const bytes = yield* original.readBytes;
      assert.deepStrictEqual(bytes, SCENE_BYTES);
    });
  });

  it.effect('keeps the scene a generation was submitted with after its draft attaches another', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* prepared;
      yield* storeScene(app, draft.id);
      yield* app.generate(ref);
      yield* checkGeneration(app, ref);

      yield* app.attachImage({
        draftId: draft.id,
        file: {},
        purpose: '',
        role: 'scene',
      });

      const original = yield* app.referenceDownload(referenceOf(ref, 1));
      const bytes = yield* original.readBytes;
      assert.deepStrictEqual(bytes, SCENE_BYTES);
    });
  });

  it.effect('renders each preview of a reference once', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      forgetCalls(applicationFixture.ports.previewRenderer.render);

      yield* app.referenceImage(referenceOf(ref, 2), TILE_640);
      const preview = yield* app.referenceImage(referenceOf(ref, 2), TILE_640);

      const bytes = yield* preview.readBytes;
      const rendered = yield* renders;
      assert.deepStrictEqual(bytes, applicationFixture.bytes.slice(0, 16));
      assert.strictEqual(rendered, 1);
    });
  });

  it.effect('fails as not found for a reference the generation does not have', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const failure = yield* Effect.flip(app.referenceDownload(referenceOf(ref, 3)));

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });

  it.effect('fails as not found for the references of a deleted generation', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* app.deleteGeneration(ref);

      const failure = yield* Effect.flip(app.referenceImage(referenceOf(ref, 1), TILE_640));

      assert.strictEqual(failure._tag, 'NotFoundError');
    });
  });
});
