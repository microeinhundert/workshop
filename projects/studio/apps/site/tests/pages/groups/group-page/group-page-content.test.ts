// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, Effect, Layer, Option, Predicate, Schema } from 'effect';

import { GroupPageContent, groupPageContentProps, isStatusRefreshing, settledImages, shownGroup } from '#src/pages/groups/group-page/group-page-content.ts';
import { CONTENT_RESULTS, ContentState } from '#tests/helpers/group-page-content-results.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

import heroStyles from '#src/features/results/ui/group-hero/group-hero.module.css';

/**
 * What the content reports: a click on "Add images", on "Delete group" or on "Refresh", on "Try again" and the image
 * opened.
 */
const ContentHostMessage = UiSchema.TaggedEnum({
  ClickedAddImages: {},
  ClickedDeleteGroup: {},
  ClickedRefresh: {},
  ClickedRetry: {},
  OpenedImage: {
    index: Schema.Int,
  },
});

/**
 * A component that draws the content of the group's page for its queries in the given state and keeps in its Model
 * only what the content last reported.
 */
const ContentHost = Html.component({
  message: ContentHostMessage,
  model: Schema.Struct({
    reported: Schema.String,
  }),
  name: 'ContentHost',
  props: Schema.Struct({
    state: ContentState,
  }),
}).make({
  init: () => {
    return {
      reported: '',
    };
  },
  update: {
    ClickedAddImages: ($) => {
      return $.evolve({
        reported: 'clicked add images',
      });
    },
    ClickedDeleteGroup: ($) => {
      return $.evolve({
        reported: 'clicked delete group',
      });
    },
    ClickedRefresh: ($) => {
      return $.evolve({
        reported: 'clicked refresh',
      });
    },
    ClickedRetry: ($) => {
      return $.evolve({
        reported: 'clicked retry',
      });
    },
    OpenedImage: ($, { index }) => {
      return $.evolve({
        reported: `opened image ${index}`,
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      GroupPageContent(h, {
        onAdded: ContentHostMessage.ClickedAddImages(),
        onDelete: ContentHostMessage.ClickedDeleteGroup(),
        onOpen: (index) => {
          return ContentHostMessage.OpenedImage({
            index,
          });
        },
        onRefresh: ContentHostMessage.ClickedRefresh(),
        onRetry: ContentHostMessage.ClickedRetry(),
        props: {
          content: groupPageContentProps(CONTENT_RESULTS.get(h.props.state), false),
          state: {
            enter: 'none',
            opener: Option.none(),
            selection: Option.none(),
          },
          zone: Option.none(),
        },
      }),
      h.output.children(model.reported),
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
 * What a rendered group page content shows: its alert, whether it is an inert stand-in, whether its hero is of the
 * cover's height and how many tiles it draws.
 */
interface ShownContent {
  readonly alert: string | undefined;
  readonly busy: boolean;
  readonly covered: boolean;
  readonly tiles: number;
}

/**
 * What a rendered group page content shows, with the queries it fetched.
 */
interface FetchedContent extends ShownContent {
  readonly fetched: readonly string[];
}

/**
 * What the content shows: whether it is busy and inert, its tiles, whether the hero takes the cover's height and its
 * alert.
 */
const shownContent = (view: Element): ShownContent => {
  return {
    alert: view.querySelector('[role="alert"]')?.textContent,
    busy: Predicate.isNotNull(view.querySelector('[aria-busy="true"] > [inert]')),
    covered: Predicate.isNotNull(view.querySelector(`.${heroStyles.stage}[data-covered]`)),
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

      assert.deepStrictEqual<FetchedContent>(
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
          fetched: ['@microeinhundert/studio-site/features/results/client/result-queries/ResultInfo'],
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

  it('offers the delete dialog and the followed images only for a loaded group', () => {
    const states = Array.map(ContentState.literals, (state) => {
      const props = groupPageContentProps(CONTENT_RESULTS.get(state), false);

      return [state, Option.isSome(shownGroup(props)), Option.isSome(settledImages(props)), isStatusRefreshing(props)];
    });

    assert.deepStrictEqual(states, [
      ['empty', true, true, false],
      ['failed', false, false, false],
      ['loaded', true, true, false],
      ['loading', false, false, false],
    ]);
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
