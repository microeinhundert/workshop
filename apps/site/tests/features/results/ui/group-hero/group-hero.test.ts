// @vitest-environment happy-dom
import { UiSchema } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { HtmlLocator, HtmlPlay, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Loading } from '@studio/ui/primitives/loading/loading.ts';
import { Array, Effect, Option, Schema, Struct } from 'effect';

import { type GroupItemSchema, GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupHero } from '#src/features/results/ui/group-hero/group-hero.ts';
import { STAND_IN_GROUP } from '#src/features/results/ui/group-page/group-page-stand-in.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { counts, group } from '#tests/helpers/group-states.ts';

import styles from '#src/features/results/ui/group-hero/group-hero.module.css';

/**
 * A ready image of the group at the given position, with its preview.
 */
const readyImage = (index: number): typeof GroupItemSchema.Type => {
  return {
    draftId: DraftIdSchema.make('draft'),
    error: Option.none(),
    imageUrl: `/preview/draft/job-${index}`,
    index,
    requestId: RequestIdSchema.make(`job-${index}`),
    status: 'Ready',
  };
};

/**
 * A settled group of two ready images.
 */
const LOADED = group({
  count: 2,
  counts: counts({
    ready: 2,
  }),
  items: [readyImage(1), readyImage(2)],
});

/**
 * A group that has no images yet.
 */
const EMPTY = group({
  count: 0,
  counts: counts({}),
});

/**
 * What the hero is given, and what its controls last reported.
 */
const HeroHostProps = Schema.Struct({
  group: GroupStateSchema,
  isPlaceholder: Schema.Boolean,
  isRefreshing: Schema.Boolean,
});

/**
 * The presses the hero reports.
 */
const HeroHostMessage = UiSchema.TaggedEnum({
  PressedDelete: {},
  PressedRefresh: {},
});

/**
 * A component that draws the hero of its group in a loading region, as its page does, and shows the press it last
 * heard.
 */
const HeroHost = Html.component({
  message: HeroHostMessage,
  model: Schema.Struct({
    pressed: Schema.String,
  }),
  name: 'HeroHost',
  props: HeroHostProps,
}).make({
  init: () => {
    return {
      pressed: 'nothing',
    };
  },
  update: {
    PressedDelete: ($) => {
      return $.evolve({
        pressed: 'delete',
      });
    },
    PressedRefresh: ($) => {
      return $.evolve({
        pressed: 'refresh',
      });
    },
  },
  view: (h, model) => {
    return h.main.children(
      h.output.id('pressed').children(`Pressed ${model.pressed}`),
      Loading.Region(h, {
        props: {
          isLoading: h.props.isPlaceholder,
          label: 'Loading the group',
        },
        view: [
          GroupHero(h, {
            addition: [],
            onDelete: HeroHostMessage.PressedDelete(),
            onRefresh: HeroHostMessage.PressedRefresh(),
            props: h.props,
          }),
        ],
      }),
    );
  },
});

/**
 * The props of a hero of the given group, its stand-in when `isPlaceholder`, that is not refreshing.
 */
const heroOf = (shown: typeof GroupStateSchema.Type, isPlaceholder = false) => {
  return {
    group: shown,
    isPlaceholder,
    isRefreshing: false,
  };
};

/**
 * Renders the hero on the server and hydrates it; succeeds with the element that holds it.
 */
const renderedHero = Effect.fn('renderedHero')(function* (props: typeof HeroHostProps.Type) {
  const { container } = yield* ssr(HeroHost, props);

  return container;
});

/**
 * What the hero shows: its title, its summary, whether its text shimmers, whether its stage takes the cover's height
 * and how many images its cover lays out.
 */
const shownHero = (view: Element) => {
  return {
    cover: view.querySelectorAll('[aria-hidden="true"] img').length,
    covered: view.querySelector(`.${styles.stage}[data-covered]`) !== null,
    shimmers: view.querySelector('#group-summary [data-placeholder]') !== null,
    summary: view.querySelector('#group-summary')?.textContent,
    title: view.querySelector('h1')?.textContent,
  };
};

layer(TestHost.layer())('Group hero', (it) => {
  it.effect('shows the title and summary of a loaded group over the cover of its ready images', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero(heroOf(LOADED));

      assert.deepStrictEqual(shownHero(view), {
        cover: 2,
        covered: true,
        shimmers: false,
        summary: 'Mar 4, 2026 · 2 ready · 2k resolution',
        title: '2 images',
      });
    });
  });

  it.effect('gives the stand-in the height of the cover, with shimmering text and no image behind it', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero(heroOf(STAND_IN_GROUP.value, true));

      assert.deepStrictEqual(Struct.pick(shownHero(view), ['cover', 'covered', 'shimmers']), {
        cover: 0,
        covered: true,
        shimmers: true,
      });
    });
  });

  it.effect('draws a group without images without a cover', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero(heroOf(EMPTY));

      assert.deepStrictEqual(Struct.pick(shownHero(view), ['cover', 'covered']), {
        cover: 0,
        covered: false,
      });
    });
  });

  it.effect('turns "Refresh status" off while the group is refreshing', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero({
        ...heroOf(LOADED),
        isRefreshing: true,
      });

      assert.deepStrictEqual(
        Array.map(Array.fromIterable(view.querySelectorAll('button')), (button) => {
          return [button.id, button.disabled];
        }),
        [
          ['delete-group', false],
          ['refresh', true],
        ],
      );
    });
  });

  it.effect('reports the presses of "Delete group" and "Refresh status"', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(HeroHost, heroOf(LOADED));

      yield* play.click(
        HtmlLocator.role('button', {
          name: 'Delete group',
        }),
      );
      yield* play.expect(Locator.attr('id', 'pressed')).toHaveText('Pressed delete');
      yield* play.click(
        HtmlLocator.role('button', {
          name: 'Refresh status',
        }),
      );
      yield* play.expect(Locator.attr('id', 'pressed')).toHaveText('Pressed refresh');
    });
  });

  it.effect('passes every accessibility check, loaded, loading and empty', () => {
    return Effect.gen(function* () {
      const views = yield* Effect.forEach([heroOf(LOADED), heroOf(STAND_IN_GROUP.value, true), heroOf(EMPTY)], renderedHero, {
        concurrency: 1,
      });

      const violations = yield* Effect.forEach(views, accessibilityViolations, {
        concurrency: 1,
      });

      assert.deepStrictEqual(violations.flat(), []);
    });
  });
});
