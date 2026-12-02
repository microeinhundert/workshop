import { NodeHttpServer } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Schema } from 'effect';
import { HttpClient, HttpClientResponse, HttpRouter } from 'effect/http';

import { COMMONS_PREFIX, fakeSnapshotProviderRoutes, OPENVERSE_PREFIX } from '#src/features/stand-in/lib/fake-snapshot-provider-routes.ts';
import { COMMONS_FILE_COUNT, COMMONS_FIRST_PAGE_ID } from '#src/features/stand-in/model/commons-answers.ts';

/**
 * The fake snapshot providers on a test server, with a client that calls them.
 */
const fakeProvidersLayer = HttpRouter.serve(fakeSnapshotProviderRoutes, {
  disableListenLog: true,
  disableLogger: true,
}).pipe(Layer.provideMerge(NodeHttpServer.layerTest));

/**
 * The pages a Commons answer holds, as far as these tests read them.
 */
const CommonsAnswerSchema = Schema.Struct({
  query: Schema.Struct({
    pages: Schema.Array(
      Schema.Struct({
        pageid: Schema.Finite,
        title: Schema.String,
      }),
    ),
  }),
});

/**
 * Reads the pages of a Commons answer.
 */
const commonsPages = (response: HttpClientResponse.HttpClientResponse) => {
  return Effect.map(HttpClientResponse.schemaBodyJson(CommonsAnswerSchema)(response), (answer) => {
    return answer.query.pages;
  });
};

layer(fakeProvidersLayer)('Fake snapshot provider routes', (it) => {
  it.effect('finds the same photographs on Commons for any search', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get(`${COMMONS_PREFIX}/w/api.php`, {
        urlParams: {
          generator: 'search',
          gsrsearch: 'anything',
        },
      });

      const pages = yield* commonsPages(response);

      assert.lengthOf(pages, COMMONS_FILE_COUNT);
      assert.deepStrictEqual(
        Array.head(pages),
        Option.some({
          pageid: COMMONS_FIRST_PAGE_ID,
          title: 'File:Biergarten_1.jpg',
        }),
      );
    });
  });

  it.effect('answers the detail of the photograph a page id names', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get(`${COMMONS_PREFIX}/w/api.php`, {
        urlParams: {
          pageids: `${COMMONS_FIRST_PAGE_ID + 2}`,
        },
      });

      const pages = yield* commonsPages(response);

      assert.deepStrictEqual(pages, [
        {
          pageid: COMMONS_FIRST_PAGE_ID + 2,
          title: 'File:Biergarten_3.jpg',
        },
      ]);
    });
  });

  it.effect('finds no photograph on Openverse', () => {
    return Effect.gen(function* () {
      const response = yield* HttpClient.get(`${OPENVERSE_PREFIX}/v1/images/`);

      const answer = yield* HttpClientResponse.schemaBodyJson(
        Schema.Struct({
          results: Schema.Array(Schema.Unknown),
        }),
      )(response);

      assert.lengthOf(answer.results, 0);
    });
  });
});
