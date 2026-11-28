// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Array, Cause, Effect, Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupPageContent, groupPageContentProps, isStatusRefreshing, settledImages, shownGroup } from '#src/features/results/ui/group-page/group-page-content.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { counts, group } from '#tests/helpers/group-states.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

import heroStyles from '#src/features/results/ui/group-hero/group-hero.module.css';

/**
 * A settled group of one ready image, the image without a preview.
 */
const LOADED = group({
  count: 1,
  counts: counts({
    ready: 1,
  }),
  items: [
    {
      draftId: group().draftId,
      error: Option.none(),
      index: 1,
      requestId: group().requestId,
      status: 'Ready',
    },
  ],
});

/**
 * A group that has no images yet.
 */
const EMPTY = group({
  count: 0,
  counts: counts({}),
});

/**
 * The states of the group's queries the content is drawn for.
 */
const ContentState = Schema.Literals(['empty', 'failed', 'loaded', 'loading']);

/**
 * The result of the group's queries in each state the content is drawn for.
 */
const RESULTS: Readonly<Record<typeof ContentState.Type, AsyncResult.AsyncResult<typeof GroupStateSchema.Type, OperationError>>> = {
  empty: AsyncResult.success(EMPTY),
  failed: AsyncResult.failure(
    Cause.fail(
      OperationError.make({
        message: 'Studio could not load the group',
      }),
    ),
  ),
  loaded: AsyncResult.success(LOADED),
  loading: AsyncResult.initial(),
};

/**
 * What the content reports, which the host ignores.
 */
const ContentHostMessage = UiSchema.TaggedEnum({
  Reported: {},
});

/**
 * A component that draws the content of the group's page for its queries in the given state.
 */
const ContentHost = Html.component({
  message: ContentHostMessage,
  model: Schema.Struct({}),
  name: 'ContentHost',
  props: Schema.Struct({
    state: ContentState,
  }),
}).make({
  init: () => {
    return {};
  },
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return h.main.children(
      GroupPageContent(h, groupPageContentProps(RESULTS[h.props.state], false), {
        onAdded: ContentHostMessage.Reported(),
        onDelete: ContentHostMessage.Reported(),
        onRefresh: ContentHostMessage.Reported(),
        openAt: () => {
          return ContentHostMessage.Reported();
        },
      }),
    );
  },
});

/**
 * The test host, with the Studio RPC client the composition queries through.
 */
const contentLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

/**
 * Renders the content on the server and hydrates it in the given state.
 */
const renderedContent = (state: typeof ContentState.Type) => {
  return ssr(ContentHost, {
    state,
  });
};

/**
 * What the content shows: whether it is busy and inert, its tiles, whether the hero takes the cover's height and its
 * alert.
 */
const shownContent = (view: Element) => {
  return {
    alert: view.querySelector('[role="alert"]')?.textContent,
    busy: view.querySelector('[aria-busy="true"] > [inert]') !== null,
    covered: view.querySelector(`.${heroStyles.stage}[data-covered]`) !== null,
    tiles: view.querySelectorAll('button[aria-label^="Open"]').length,
  };
};

layer(contentLayer, {
  buildPerTest: true,
})('Group page content', (it) => {
  it.effect('draws the loading group as an inert stand-in of four blank tiles under a hero of the cover height, and loads no composition for it', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('loading');

      assert.deepStrictEqual(
        {
          ...shownContent(page.container),
          fetched: page.root.fetches().length,
        },
        {
          alert: undefined,
          busy: true,
          covered: true,
          fetched: 0,
          tiles: 4,
        },
      );
    });
  });

  it.effect('draws the loaded group live, with its images and the composition of its first ready image', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('loaded');

      assert.deepStrictEqual<unknown>(
        {
          ...shownContent(page.container),
          fetched: Array.map(page.root.fetches(), ({ query }) => {
            return query;
          }),
        },
        {
          alert: undefined,
          busy: false,
          covered: false,
          fetched: ['@studio/site/features/results/client/result-queries/ResultInfo'],
          tiles: 1,
        },
      );
    });
  });

  it.effect('draws a group without images without tiles', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('empty');

      assert.deepStrictEqual(shownContent(page.container), {
        alert: undefined,
        busy: false,
        covered: false,
        tiles: 0,
      });
    });
  });

  it.effect('shows why the group could not load as an alert, without the group', () => {
    return Effect.gen(function* () {
      const page = yield* renderedContent('failed');

      assert.deepStrictEqual(shownContent(page.container), {
        alert: 'Studio could not load the group',
        busy: false,
        covered: false,
        tiles: 0,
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

  it.effect('offers the delete dialog and the followed images only for a loaded group', () => {
    return Effect.sync(() => {
      const states = Array.map(ContentState.literals, (state) => {
        const props = groupPageContentProps(RESULTS[state], false);

        return [state, Option.isSome(shownGroup(props)), Option.isSome(settledImages(props)), isStatusRefreshing(props)];
      });

      assert.deepStrictEqual(states, [
        ['empty', true, true, false],
        ['failed', false, false, false],
        ['loaded', true, true, false],
        ['loading', false, false, false],
      ]);
    });
  });
});
