// @vitest-environment happy-dom

import { Component } from '@effect/ui';
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { Effect } from 'effect';

import { GroupPageEvents } from '#src/pages/groups/group-page/group-page-messages.ts';
import { GroupPageNoDeps, RefreshGroup } from '#src/pages/groups/group-page/group-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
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
 * The hero header of the group, which holds its controls.
 */
const HEADER = Locator.tag('header');

/**
 * The line that tells where the group stands.
 */
const PROGRESS = HtmlLocator.role('region', {
  name: 'Group progress',
});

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
        .expect(heading('Nov 18, 2026'))
        .toExist()
        .expect(Locator.attr('id', 'group-summary'))
        .toHaveText('1 image · 1 ready · 2k resolution')
        .expect(button('Open Image 1'))
        .toExist()
        .expect(button('Delete group'))
        .toExist()
        .expect(button('Refresh status'))
        .toExist();
    });
  });

  it.effect('puts "Refresh status" in the header beside "Delete group", where pressing it loads the group again and turns it off until the progress opens', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene
        .loaded('saved', finishedGroup(ADDRESS))
        .expectMount(placedTile('none', 0))
        .expect(Locator.inside(HEADER, button('Delete group')))
        .toExist()
        .expect(Locator.inside(HEADER, button('Refresh status')))
        .toBeDisabled(false)
        .click(button('Refresh status'))
        .expectExact(RefreshGroup.make(ADDRESS))
        .resolve(RefreshGroup, Component.noop)
        .keepPending('progress')
        .expect(Locator.inside(HEADER, button('Refresh status')))
        .toBeDisabled();
    });
  });

  it.effect('turns "Refresh status" off while the group generates, whose progress tells how many images are ready', () => {
    return Effect.gen(function* () {
      const scene = yield* groupScene;

      scene
        .loaded(
          'saved',
          group({
            counts: counts({
              ready: 1,
            }),
            polling: {
              continuePolling: true,
            },
          }),
        )
        .expect(Locator.inside(HEADER, button('Refresh status')))
        .toBeDisabled()
        .expect(Locator.inside(PROGRESS, Locator.attr('id', 'notice')))
        .toHaveText('1 of 4 ready')
        .expect(Locator.inside(PROGRESS, HtmlLocator.role('progressbar')))
        .toHaveAttribute('value', '1');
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
        .expect(heading('Mar 4, 2026'))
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
