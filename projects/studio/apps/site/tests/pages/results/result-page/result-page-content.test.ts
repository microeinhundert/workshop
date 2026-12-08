// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, Filter, Function, Layer, Option, pipe, Predicate, Schema, String } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ResultInfoSchema } from '#src/features/results/model/result-views.ts';
import { ResultPageContent, resultPageContentProps } from '#src/pages/results/result-page/result-page-content.ts';
import { ResultPageMessage } from '#src/pages/results/result-page/result-page-messages.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { CITING_RESULT } from '#tests/helpers/citing-result.ts';
import { finishedResult } from '#tests/helpers/page-views.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

/**
 * The states of the result's query the content is drawn for: loading, loaded with its references and lineage, loaded
 * without any, and failed.
 */
const ContentState = Schema.Literals(['empty', 'failed', 'grouped', 'loaded', 'loading']);

/**
 * A result without references, layout or lineage.
 */
const BARE_RESULT = finishedResult(generationRef('draft', 'result'));

/**
 * The result of the result's query in each state the content is drawn for.
 */
const CONTENT_RESULTS = LookupTable.make<typeof ContentState.Type, AsyncResult.AsyncResult<typeof ResultInfoSchema.Type, CallFailure>>({
  empty: AsyncResult.success(BARE_RESULT),
  failed: AsyncResult.fail(
    NotFoundError.make({
      message: 'Generation not found',
    }),
  ),
  grouped: AsyncResult.success({
    ...BARE_RESULT,
    lineage: [
      {
        relation: 'group',
        url: '/groups/draft/group',
      },
    ],
  }),
  loaded: AsyncResult.success(CITING_RESULT),
  loading: AsyncResult.initial(),
});

/**
 * A component that draws the content of the result's page for its query in the given state.
 */
const ContentHost = Html.component({
  message: ResultPageMessage,
  model: Schema.Struct({}),
  name: 'ContentHost',
  props: Schema.Struct({
    state: ContentState,
  }),
}).make({
  init: Function.constant({}),
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return h.main.children(
      ResultPageContent(h, {
        props: resultPageContentProps(CONTENT_RESULTS.get(h.props.state), Option.none()),
      }),
    );
  },
});

/**
 * The test host, with the router the viewer's download navigates through and the Studio RPC client its commands and
 * details query through.
 */
const contentLayer = Layer.mergeAll(
  Router.memory({
    routes: StudioRoute,
    url: '/library',
  }),
  studioClientLayer,
).pipe(Layer.provideMerge(TestHost.layer()));

/**
 * Renders the content on the server and hydrates it in the given state.
 */
const renderedContent = (state: typeof ContentState.Type) => {
  return ssr(ContentHost, {
    state,
  });
};

/**
 * What a rendered result page content shows: its alert, whether its stage is an inert stand-in, the image, the way
 * back and the labels of its actions.
 */
interface ShownContent {
  readonly actions: readonly (null | string)[];
  readonly alert: string | undefined;
  readonly back: null | string | undefined;
  readonly busy: boolean;
  readonly image: null | string | undefined;
}

/**
 * What the content shows.
 */
const shownContent = (view: Element): ShownContent => {
  return {
    actions: pipe(
      Array.fromIterable(view.querySelectorAll('button[aria-label]')),
      Array.filterMap((button) => {
        return pipe(
          button.getAttribute('aria-label'),
          Filter.fromPredicate((label) => {
            return label !== 'Previous image' && label !== 'Next image';
          }),
        );
      }),
    ),
    alert: view.querySelector('[role="alert"]')?.textContent,
    back: view.querySelector('a[aria-label="Back"]')?.getAttribute('href'),
    busy: Predicate.isNotNull(view.querySelector('[aria-busy="true"] > [inert]')),
    image: view.querySelector('[aria-roledescription="slide"] img[alt="Generated image"]')?.getAttribute('src'),
  };
};

layer(contentLayer, {
  buildPerTest: true,
})('Result page content', (it) => {
  it.effect('draws the loading result as an inert stand-in slide without its actions, the way back live', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('loading');

      assert.deepStrictEqual<ShownContent>(shownContent(page.container), {
        actions: [],
        alert: undefined,
        back: '/library',
        busy: true,
        image: undefined,
      });
    });
  });

  it.effect('draws the loaded result full screen with its star, its details and its deletion, and the way back to the library', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('loaded');

      assert.deepStrictEqual<ShownContent>(shownContent(page.container), {
        actions: ['Favorite', 'Details', 'Delete'],
        alert: undefined,
        back: '/library',
        busy: false,
        image: CITING_RESULT.previewUrl,
      });
    });
  });

  it.effect('draws a result without references or lineage as any other', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('empty');

      assert.deepStrictEqual<ShownContent>(shownContent(page.container), {
        actions: ['Favorite', 'Details', 'Delete'],
        alert: undefined,
        back: '/library',
        busy: false,
        image: BARE_RESULT.previewUrl,
      });
    });
  });

  it.effect('names the image by the day it was made and links to its group, without a place to count', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('grouped');

      assert.deepStrictEqual(
        [page.container.querySelector('header strong')?.textContent, page.container.querySelector('header a')?.getAttribute('href'), String.includes(page.container.textContent ?? '', '1 of 1')],
        ['Nov 18, 2026', '/groups/draft/group', false],
      );
    });
  });

  it.effect('shows why the result could not load as an alert, without the image', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('failed');

      assert.deepStrictEqual<ShownContent>(shownContent(page.container), {
        actions: [],
        alert: 'Generation not found',
        back: undefined,
        busy: false,
        image: undefined,
      });
    });
  });

  it.effect('passes every accessibility check, loading, loaded, empty and failed', () => {
    return Effect.gen(function* () {
      const pages = yield* Effect.forEach(ContentState.literals, renderedContent, {
        concurrency: 1,
      });

      const violations = yield* Effect.forEach(
        pages,
        ({ container }) => {
          return accessibilityViolations(container);
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(violations.flat(), []);
    });
  });
});
