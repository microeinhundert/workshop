import { TestFiles } from '@effect/ui/html/testing';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Layer } from 'effect';
import { HttpClient, HttpClientRequest, HttpClientResponse } from 'effect/http';
import { TestClock } from 'effect/testing';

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
 * The names, types and bytes of the files the browser was asked to save.
 */
const saved = Effect.gen(function* () {
  const files = yield* TestFiles.downloads;

  return yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(
        Effect.promise(() => {
          return file.text();
        }),
        (text) => {
          return [file.name, file.type, text];
        },
      );
    },
    {
      concurrency: 1,
    },
  );
});

describe('Image downloads', () => {
  layer(Layer.mergeAll(TestFiles.layer, answering), {
    buildPerTest: true,
  })('saving', (it) => {
    it.effect('saves every image one after the other, from its original download, under a name of its generation', () => {
      return Effect.gen(function* () {
        const failed = yield* downloadImages([generationRef('draft', 'first'), generationRef('draft', 'third')]);

        const files = yield* saved;

        assert.deepStrictEqual(failed, []);
        assert.deepStrictEqual(files, [
          ['studio-draft-first.png', 'image/png', '/download/draft/first'],
          ['studio-draft-third.png', 'image/png', '/download/draft/third'],
        ]);
      });
    });

    it.effect('counts an image whose download stalls as one it could not save, and goes on with the others', () => {
      return Effect.gen(function* () {
        const fiber = yield* Effect.forkChild(downloadImages([generationRef('draft', 'stalled'), generationRef('draft', 'third')]));

        yield* TestClock.adjust(Duration.minutes(2));

        const failed = yield* Fiber.join(fiber);
        const files = yield* saved;

        assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-stalled')]);
        assert.lengthOf(files, 1);
      });
    });

    it.effect('names the images it could not save and goes on with the others', () => {
      return Effect.gen(function* () {
        const failed = yield* downloadImages([generationRef('draft', 'first'), generationRef('draft', 'second'), generationRef('draft', 'third')]);

        const files = yield* saved;

        assert.deepStrictEqual(failed, [ImageKeySchema.make('draft-second')]);
        assert.deepStrictEqual(
          Array.map(files, ([name]) => {
            return name;
          }),
          ['studio-draft-first.png', 'studio-draft-third.png'],
        );
      });
    });
  });
});
