// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@studio/ui/primitives/modal/inert-page.ts';
import { Effect } from 'effect';

import { GroupPageEvents } from '#src/pages/groups/group-page/group-page-messages.ts';
import { GroupPageNoDeps } from '#src/pages/groups/group-page/group-page.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { counts, group } from '#tests/helpers/group-states.ts';
import { placedTile, withStandInTiles } from '#tests/helpers/library-page-scenes.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';

/**
 * The group the page addresses.
 */
const ADDRESS = generationRef('draft', 'group');

/**
 * The announcement of the page's loading region.
 */
const STATUS = HtmlLocator.role('status');

/**
 * The page's region while it loads.
 */
const BUSY = Locator.attr('aria-busy', 'true');

/**
 * The heading of the given name.
 */
const heading = (name: string) => {
  return HtmlLocator.role('heading', {
    name,
  });
};

/**
 * The control of the given name.
 */
const button = (name: string) => {
  return HtmlLocator.role('button', {
    name,
  });
};

/**
 * A scene of the page of the group, with the motion of the four tiles of its stand-in acknowledged.
 */
const groupScene = Effect.map(
  HtmlScene.make(GroupPageNoDeps, {
    route: StudioRoute.Group({
      params: ADDRESS,
      search: {},
    }),
  }),
  (scene) => {
    return withStandInTiles(scene, 4);
  },
);

describe('Group page scenes', () => {
  it.effect('announces the loading group over its inert stand-in', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene.keepPending('saved').expect(STATUS).toHaveText('Loading the group').expect(BUSY).toExist().expect(Locator.attr('inert')).toExist();
    });
  });

  it.effect('shows the group its query answers with: its title, summary and images, with its controls', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene
        .loaded('saved', finishedGroup(ADDRESS))
        .expectMount(placedTile('none', 0))
        .expect(BUSY)
        .toBeAbsent()
        .expect(heading('1 image'))
        .toExist()
        .expect(Locator.attr('id', 'group-summary'))
        .toHaveText('Nov 18, 2026 · 1 ready · 2k resolution')
        .expect(button('Open Image 1'))
        .toExist()
        .expect(button('Delete group'))
        .toExist()
        .expect(button('Refresh status'))
        .toExist();
    });
  });

  it.effect('tells that a group without images has none yet', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene
        .loaded(
          'saved',
          group({
            count: 0,
            counts: counts({}),
          }),
        )
        .expect(heading('0 images'))
        .toExist()
        .expect(Locator.tag('img'))
        .toBeAbsent();
    });
  });

  it.effect('shows why the group could not load, and reports the failure of its lookup', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene
        .loadFailed(
          'saved',
          OperationError.make({
            message: 'Studio could not load the group',
          }),
        )
        .emitted(
          GroupPageEvents.FailedLookup({
            failure: 'OperationError',
          }),
        )
        .expect(HtmlLocator.role('alert'))
        .toHaveText('Studio could not load the group')
        .expect(button('Delete group'))
        .toBeAbsent();
    });
  });

  it.effect('asks in an alert dialog before it deletes the group', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene
        .loaded('saved', finishedGroup(ADDRESS))
        .expectMount(placedTile('none', 0))
        .click(button('Delete group'))
        .expectMount(
          InertPage({
            open: true,
          }),
        )
        .expect(HtmlLocator.role('alertdialog'))
        .toExist();
    });
  });
});
