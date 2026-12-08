// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Array, DateTime, Effect, Option, Predicate, Struct } from 'effect';

import { STAND_IN_GROUP } from '#src/pages/groups/group-page/group-page-stand-in.ts';
import { EMPTY_GROUP, HeroHost, type HeroHostProps, heroOf, LOADED_GROUP } from '#tests/helpers/group-hero-host.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

import styles from '#src/features/results/ui/group-hero/group-hero.module.css';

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
    covered: Predicate.isNotNull(view.querySelector(`.${styles.stage}[data-covered]`)),
    shimmers: Predicate.isNotNull(view.querySelector('#group-summary [data-placeholder]')),
    summary: view.querySelector('#group-summary')?.textContent,
    title: view.querySelector('h1')?.textContent,
  };
};

layer(TestHost.layer())('Group hero', (it) => {
  it.effect('shows the title and summary of a loaded group over the cover of its ready images', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero(heroOf(LOADED_GROUP));

      assert.deepStrictEqual(shownHero(view), {
        cover: 2,
        covered: true,
        shimmers: false,
        summary: '2 images · 2 ready · 2k resolution',
        title: 'Mar 4, 2026',
      });
    });
  });

  it.effect('titles the group by the day it was made in the viewer’s zone once it is known', () => {
    return Effect.gen(function* () {
      const evening = {
        ...LOADED_GROUP,
        created: DateTime.makeUnsafe('2026-03-04T02:00:00.000Z'),
      };

      const inUtc = yield* renderedHero(heroOf(evening));
      const inNewYork = yield* renderedHero(heroOf(evening, false, Option.some(NEW_YORK)));

      assert.deepStrictEqual([shownHero(inUtc).title, shownHero(inNewYork).title], ['Mar 4, 2026', 'Mar 3, 2026']);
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
      const view = yield* renderedHero(heroOf(EMPTY_GROUP));

      assert.deepStrictEqual(Struct.pick(shownHero(view), ['cover', 'covered']), {
        cover: 0,
        covered: false,
      });
    });
  });

  it.effect('lays "Refresh status" right after "Delete group" while the group is not refreshing', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero(heroOf(LOADED_GROUP));

      assert.deepStrictEqual(
        Array.map(Array.fromIterable(view.querySelectorAll('button')), (button) => {
          return [button.id, button.disabled];
        }),
        [
          ['delete-group', false],
          ['refresh', false],
        ],
      );
    });
  });

  it.effect('offers no "Refresh status" while the group is refreshing by itself', () => {
    return Effect.gen(function* () {
      const view = yield* renderedHero({
        ...heroOf(LOADED_GROUP),
        isRefreshing: true,
      });

      assert.deepStrictEqual(
        Array.map(Array.fromIterable(view.querySelectorAll('button')), (button) => {
          return button.id;
        }),
        ['delete-group'],
      );
    });
  });

  it.effect('passes every accessibility check, loaded, loading and empty', () => {
    return Effect.gen(function* () {
      const views = yield* Effect.forEach([heroOf(LOADED_GROUP), heroOf(STAND_IN_GROUP.value, true), heroOf(EMPTY_GROUP)], renderedHero, {
        concurrency: 1,
      });

      const violations = yield* Effect.forEach(views, accessibilityViolations, {
        concurrency: 1,
      });

      assert.deepStrictEqual(violations.flat(), []);
    });
  });
});
