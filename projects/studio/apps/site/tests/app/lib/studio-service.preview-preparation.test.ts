import { assert, layer } from '@effect/vitest';
import { answerAlways, answerNext, forgetCalls, recordedCalls } from '@microeinhundert/test-kit';
import { Effect, Schema } from 'effect';

import type { PreviewRequest } from '#src/features/results/model/preview-spec.ts';
import { STANDARD_PREVIEW_REQUESTS } from '#src/features/results/model/standard-previews.ts';
import { PREVIEW_VERSION } from '#src/shared/lib/preview-images.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { PreviewUnavailableError } from '#src/shared/model/studio-failures.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, startedGroup, submitted } from '#tests/helpers/application-scenarios.ts';
import { keysUnder } from '#tests/helpers/bucket.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { previewPrefix } from '#tests/helpers/storage-keys.ts';

/**
 * A request for the 320-pixel tile preview, one of the standard previews.
 */
const TILE_320: PreviewRequest = {
  version: PREVIEW_VERSION,
  view: 'tile',
  width: 320,
};

/**
 * The size in bytes of a preview the fixture renderer renders, and so of a working copy read back as a render source.
 */
const RENDERED_BYTES = 16;

/**
 * The wire form of a generation reference, as storage keys spell it.
 */
const wireRef = Schema.encodeEffect(GenerationRefSchema);

/**
 * The sizes of the sources the renderer rendered from, in render order.
 */
const renderedSourceSizes = ApplicationFixture.use((applicationFixture) => {
  return Effect.forEach(
    recordedCalls(applicationFixture.ports.previewRenderer.render),
    ([original]) => {
      return Effect.map(original, (data) => {
        return data.length;
      });
    },
    {
      concurrency: 1,
    },
  );
});

layer(applicationLayer, {
  buildPerTest: true,
})('Preview preparation', (it) => {
  it.effect('caches the standard previews as soon as the result is stored', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { ref } = yield* completed;

      const wire = yield* wireRef(ref);

      const prefix = previewPrefix(wire);
      assert.deepStrictEqual(keysUnder(applicationFixture.ports.bucket, prefix), [`${prefix}v2/detail-1600`, `${prefix}v2/detail-2048`, `${prefix}v2/tile-320`, `${prefix}v2/tile-640`]);
    });
  });

  it.effect('serves a standard preview without rendering it again', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      forgetCalls(applicationFixture.ports.previewRenderer.render);

      yield* app.image(ref, TILE_320);

      assert.lengthOf(recordedCalls(applicationFixture.ports.previewRenderer.render), 0);
    });
  });

  it.effect('reports the result as ready when its previews cannot be rendered', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerAlways(applicationFixture.ports.previewRenderer.render, () => {
        return Effect.fail(
          PreviewUnavailableError.make({
            message: 'Preview unavailable',
          }),
        );
      });

      const state = yield* checkGeneration(app, ref);

      assert.strictEqual(state.status, 'Ready');
    });
  });

  it.effect('renders the tiles of a large original from its working copy', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerAlways(applicationFixture.ports.previewRenderer.inspect, () => {
        return Effect.succeed({
          height: 4096,
          width: 4096,
        });
      });

      yield* checkGeneration(app, ref);

      const sizes = yield* renderedSourceSizes;
      assert.deepStrictEqual(sizes, [applicationFixture.bytes.length, applicationFixture.bytes.length, RENDERED_BYTES, RENDERED_BYTES]);
    });
  });

  it.effect('prepares the previews of only one member when a group poll sees several finish', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* startedGroup(3);

      yield* app.pollGroup({
        ...ref,
        pollCursor: 0,
      });

      assert.lengthOf(recordedCalls(applicationFixture.ports.previewRenderer.render), STANDARD_PREVIEW_REQUESTS.length);
    });
  });

  it.effect('prepares the standard previews when a stored result is checked again after its preparation failed', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.ports.previewRenderer.render, () => {
        return Effect.fail(
          PreviewUnavailableError.make({
            message: 'Preview unavailable',
          }),
        );
      });
      yield* checkGeneration(app, ref);

      yield* checkGeneration(app, ref);

      const wire = yield* wireRef(ref);
      const prefix = previewPrefix(wire);
      assert.deepStrictEqual(keysUnder(applicationFixture.ports.bucket, prefix), [`${prefix}v2/detail-1600`, `${prefix}v2/detail-2048`, `${prefix}v2/tile-320`, `${prefix}v2/tile-640`]);
    });
  });

  it.effect('checks a prepared stored result again without rendering', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      forgetCalls(applicationFixture.ports.previewRenderer.render);

      yield* checkGeneration(app, ref);

      assert.lengthOf(recordedCalls(applicationFixture.ports.previewRenderer.render), 0);
    });
  });
});
