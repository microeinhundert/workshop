import { layer } from '@effect/vitest';
import { assertFalse, assertInstanceOf, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Effect, Schema, String } from 'effect';

import { completed, prepared } from '#tests/helpers/application-scenarios.ts';
import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application.ts';
import { isStored, keysUnder } from '#tests/helpers/bucket.ts';
import { beforeFirstPut } from '#tests/helpers/put-hooks.ts';
import { previewPrefix, resultKey } from '#tests/helpers/storage-keys.ts';
import type { PreviewRequest } from '@/features/results/model/preview-policy';
import { ValidationError } from '@/shared/model/domain-errors';
import { NotFoundError } from '@/shared/model/errors';
import { type GenerationRef, GenerationRefSchema } from '@/shared/model/identity';

/**
 * A request for the 320-pixel gallery preview.
 */
const GALLERY_320: PreviewRequest = { view: 'gallery', width: 320 };

/**
 * Deletes a generation just before the first write to a storage key under the given prefix lands.
 */
const deleteBeforeWrite = Effect.fn('deleteBeforeWrite')(function* (ref: GenerationRef, prefix: string) {
  const fixture = yield* ApplicationFixture;

  const action = yield* detached((app) => {
    return app.deleteGeneration(ref);
  });

  beforeFirstPut(
    fixture.ports.bucket,
    (write) => {
      return Effect.succeed(String.startsWith(prefix)(write.key));
    },
    action,
  );
});

layer(applicationLayer, { buildPerTest: true })('Stored results', (it) => {
  it.effect('reassembles the original from successive chunks', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const first = yield* app.resultChunk(ref, 0);
      const last = yield* app.resultChunk(ref, first.next_offset);
      deepStrictEqual([first.bytes, last.bytes.length, last.eof], [fixture.bytes, 0, true]);
    });
  });

  it.effect('rejects a negative chunk offset', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      const failure = yield* Effect.flip(app.resultChunk(ref, -1));
      assertInstanceOf(failure, ValidationError);
    });
  });

  it.effect('downloads the original byte for byte', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const original = yield* app.download(ref);
      const bytes = yield* original.readBytes;
      deepStrictEqual(bytes, fixture.bytes);
    });
  });

  it.effect('renders a preview from ranged reads of the original', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const preview = yield* app.image(ref, GALLERY_320);
      const bytes = yield* preview.readBytes;
      deepStrictEqual(bytes, fixture.bytes.slice(0, 16));
    });
  });

  it.effect('renders each preview variant once', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      yield* app.image(ref, GALLERY_320);
      yield* app.image(ref, GALLERY_320);
      strictEqual(fixture.ports.previewRenderer.render.mock.calls.length, 1);
    });
  });

  it.effect('inspects the original once for its detail description', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      yield* app.resultInfo(ref);
      yield* app.resultInfo(ref);
      strictEqual(fixture.ports.previewRenderer.inspect.mock.calls.length, 1);
    });
  });

  it.effect('rejects an unsupported preview width before rendering', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const failure = yield* Effect.flip(app.image(ref, { view: 'detail', width: 999_999 }));
      assertInstanceOf(failure, ValidationError);
      strictEqual(fixture.ports.previewRenderer.render.mock.calls.length, 0);
    });
  });

  it.effect('does not serve a cached preview of a deleted generation', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* app.image(ref, GALLERY_320);
      yield* app.deleteGeneration(ref);
      const failure = yield* Effect.flip(app.image(ref, GALLERY_320));
      assertInstanceOf(failure, NotFoundError);
    });
  });

  it.effect('purges a preview whose generation was deleted while it was cached', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* completed;
      const wire = yield* Schema.encodeEffect(GenerationRefSchema)(ref);
      yield* deleteBeforeWrite(ref, previewPrefix(wire));
      const failure = yield* Effect.flip(app.image(ref, GALLERY_320));
      assertInstanceOf(failure, NotFoundError);
      deepStrictEqual(keysUnder(fixture.ports.bucket, previewPrefix(wire)), []);
    });
  });

  it.effect('purges an original whose generation was deleted while it was stored', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* prepared;
      yield* app.generate(ref);
      const wire = yield* Schema.encodeEffect(GenerationRefSchema)(ref);
      yield* deleteBeforeWrite(ref, resultKey(wire));
      const failure = yield* Effect.flip(app.poll(ref));
      assertInstanceOf(failure, NotFoundError);
      assertFalse(isStored(fixture.ports.bucket, resultKey(wire)));
    });
  });
});
