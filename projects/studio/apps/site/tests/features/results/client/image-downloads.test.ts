import { HtmlFiles } from '@effect/ui/html';
import { TestFiles } from '@effect/ui/html/testing';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Layer, Record } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';
import { strFromU8, unzipSync } from 'fflate';

import { downloadImages } from '#src/features/results/client/image-downloads.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The path the stub answers with a 404.
 */
const MISSING = '/download/draft/second';

/**
 * The path the stub never answers.
 */
const STALLED = '/download/draft/stalled';

/**
 * A client that answers every path with a PNG whose bytes are the path asked for, except {@link MISSING}, which it
 * answers with a 404. A browser reads a path against the page's origin, which Node lacks, so the stub reads it against
 * a host of its own.
 */
const answering = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.mapRequest(
    HttpClient.make((request, url) => {
      if (url.pathname === STALLED) {
        return Effect.never;
      }

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(url.pathname, {
            headers: {
              'content-type': 'image/png',
            },
            status: url.pathname === MISSING ? 404 : 200,
          }),
        ),
      );
    }),
    HttpClientRequest.prependUrl('http://studio.test'),
  ),
);

/**
 * The names and types of the files the browser was asked to save.
 */
const saved = Effect.map(TestFiles.downloads, (files) => {
  return Array.map(files, (file) => {
    return [file.name, file.type];
  });
});

/**
 * The entries of the one archive the browser was asked to save, each name with the text of its bytes.
 */
const archived = Effect.gen(function* () {
  const [archive] = yield* TestFiles.downloads;

  assert.isDefined(archive);

  const bytes = yield* HtmlFiles.readAsBytes(archive);

  return Record.map(unzipSync(bytes), (entry) => {
    return strFromU8(entry);
  });
});

describe('Image downloads', () => {
  layer(Layer.mergeAll(TestFiles.layer, answering), {
    buildPerTest: true,
  })('saving', (it) => {
    it.effect('saves the selection as one archive that holds the original of each image under a name of its generation', () => {
      return Effect.gen(function* () {
        const failed = yield* downloadImages([generationRef('draft', 'first'), generationRef('draft', 'third')]);

        const files = yield* saved;
        const entries = yield* archived;

        assert.deepStrictEqual(failed, []);
        assert.deepStrictEqual(files, [['studio-images.zip', 'application/zip']]);
        assert.deepStrictEqual(entries, {
          'studio-draft-first.png': '/download/draft/first',
          'studio-draft-third.png': '/download/draft/third',
        });
      });
    });

    it.effect('counts an image whose download stalls as one it could not save, and saves the others', () => {
      return Effect.gen(function* () {
        const fiber = yield* Effect.forkChild(downloadImages([generationRef('draft', 'stalled'), generationRef('draft', 'third')]));

        yield* TestClock.adjust(Duration.minutes(2));

        const failed = yield* Fiber.join(fiber);
        const files = yield* saved;

        assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-stalled')]);
        assert.deepStrictEqual(files, [['studio-draft-third.png', 'image/png']]);
      });
    });

    it.effect('names the images it could not save and leaves them out of the archive of the others', () => {
      return Effect.gen(function* () {
        const failed = yield* downloadImages([generationRef('draft', 'first'), generationRef('draft', 'second'), generationRef('draft', 'third')]);
        const entries = yield* archived;

        assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-second')]);
        assert.deepStrictEqual(entries, {
          'studio-draft-first.png': '/download/draft/first',
          'studio-draft-third.png': '/download/draft/third',
        });
      });
    });

    it.effect('saves nothing when no image could be read', () => {
      return Effect.gen(function* () {
        const failed = yield* downloadImages([generationRef('draft', 'second')]);
        const files = yield* saved;

        assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-second')]);
        assert.deepStrictEqual(files, []);
      });
    });
  });
});
