// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { ssr } from '@effect/ui/html/testing';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Predicate, String } from 'effect';

import type { StudioAppModel } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { StudioApp } from '#src/app/ui/studio-app/studio-app.ts';
import type { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { completed } from '#tests/helpers/application-scenarios.ts';
import { studioAppAt } from '#tests/helpers/studio-app-at.ts';

/**
 * Moves the app's Router to the page of the given result.
 */
const openResult = Effect.fnUntraced(function* (result: typeof GenerationRefSchema.Type) {
  const { push } = yield* Router.Router;

  yield* push(
    StudioRoute.Result({
      params: result,
    }),
  );
});

/**
 * What the server rendered of a result page: whether the browser adopts it, its alert, the failure the root holds,
 * the queries the browser fetched, the image, the dock entry it marks and the document title.
 */
interface ServerRenderedResult {
  readonly adopted: boolean;
  readonly alert: boolean;
  readonly current: null | string | undefined;
  readonly failedLookup: (typeof StudioAppModel.Type)['failedLookup'] | undefined;
  readonly fetched: readonly string[];
  readonly image: boolean;
  readonly title: string | undefined;
}

/**
 * What the server rendered of the page the app's Router is at.
 */
const serverRendered = Effect.gen(function* () {
  const page = yield* ssr(StudioApp, Router.props(StudioRoute));

  const result: ServerRenderedResult = {
    adopted: Array.some(page.adopted, String.startsWith('/StudioApp/ToastProvider[]/ResultPage[')),
    alert: Predicate.isNotNull(page.container.querySelector('main [role="alert"]')),
    current: page.container.querySelector('nav a[aria-current="page"]')?.getAttribute('href'),
    failedLookup: page.model?.failedLookup,
    fetched: Array.map(page.root.fetches(), ({ query }) => {
      return query;
    }),
    image: Predicate.isNotNull(page.container.querySelector('[aria-roledescription="slide"] img[alt="Generated image"]')),
    title: page.head.title,
  };

  return result;
});

layer(studioAppAt('/library'), {
  buildPerTest: true,
})('Studio app server-rendering a result', (it) => {
  it.effect('server-renders the result, which the browser adopts without fetching it again, under the library on the dock', () => {
    return Effect.gen(function* () {
      const { ref } = yield* completed;

      yield* openResult(ref);

      const rendered = yield* serverRendered;

      assert.deepStrictEqual<ServerRenderedResult>(rendered, {
        adopted: true,
        alert: false,
        current: '/library',
        failedLookup: Option.none(),
        fetched: [],
        image: true,
        title: 'Image from Jan 1, 1970, 12:00 AM UTC · FLUX Person Compose Studio',
      });
    });
  });

  it.effect('holds the failure of a result it cannot find, which the server answers with its status', () => {
    return Effect.gen(function* () {
      yield* openResult(generationRef('draft', 'missing'));

      const rendered = yield* serverRendered;

      assert.deepStrictEqual<ServerRenderedResult>(rendered, {
        adopted: true,
        alert: true,
        current: '/library',
        failedLookup: Option.some('NotFoundError'),
        fetched: [],
        image: false,
        title: 'Image · FLUX Person Compose Studio',
      });
    });
  });
});
