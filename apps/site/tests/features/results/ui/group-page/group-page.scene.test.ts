// @vitest-environment happy-dom
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { GroupPageEvents } from '#src/features/results/ui/group-page/group-page-messages.ts';
import { GroupPageNoDeps } from '#src/features/results/ui/group-page/group-page.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { counts, group } from '#tests/helpers/group-states.ts';
import { placedTile, withStandInTiles } from '#tests/helpers/library-page-scenes.ts';
import { finishedGroup } from '#tests/helpers/page-views.ts';
import { studioClientLayer } from '#tests/helpers/studio-client-layer.ts';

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
 * The test host, with the Studio RPC client the page's children query through.
 */
const pageLayer = studioClientLayer.pipe(Layer.provideMerge(TestHost.layer()));

/**
 * A scene of the page of the group, with the motion of the four tiles of its stand-in acknowledged.
 */
const groupScene = Effect.map(
  HtmlScene.make(GroupPageNoDeps, {
    address: ADDRESS,
  }),
  (scene) => {
    return withStandInTiles(scene, 4);
  },
);

layer(pageLayer)('Group page scenes', (it) => {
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
          GroupPageEvents.FailedLookupGroup({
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

      scene.loaded('saved', finishedGroup(ADDRESS)).expectMount(placedTile('none', 0)).click(button('Delete group')).expect(HtmlLocator.role('alertdialog')).toExist();
    });
  });
});
