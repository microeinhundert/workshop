// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Motion } from '@microeinhundert/studio-ui/shared/ui/motion/motion.ts';
import { Effect, Option, Schema } from 'effect';

import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupsPageModel } from '#src/pages/groups/groups-page/groups-page-messages.ts';
import { GroupsPageNoDeps } from '#src/pages/groups/groups-page/groups-page.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { groupsPageHref, libraryPageHref } from '#src/shared/ui/listing-pages.ts';
import { BUSY, FACTS, NEWEST, NO_GROUPS, ONE_GROUP, READY_GROUP, STATUS } from '#tests/helpers/groups-page-fixtures.ts';

/**
 * The page of {@link ONE_GROUP} once a second group joined it.
 */
const TWO_GROUPS: ListingPage = {
  generations: [
    READY_GROUP,
    {
      ...READY_GROUP,
      requestId: RequestIdSchema.make('joined'),
      viewUrl: '/groups/draft/joined',
    },
  ],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * The motion of a folder entering as `enter` says at `index` of the listing.
 */
const placedFolder = (enter: 'none' | 'rise', index: number) => {
  return Motion.Animate({
    enter,
    isLeaving: false,
    layout: String(index),
  });
};

/**
 * The listing's failure copy.
 */
const ALERT = HtmlLocator.role('alert');

/**
 * The cursor of the page after the shown one.
 */
const OLDER = ListingCursorSchema.make('older');

/**
 * A scene of the newest groups with the motion of its three stand-in folders acknowledged.
 */
const groupsScene = Effect.map(HtmlScene.make(GroupsPageNoDeps, NEWEST), (scene) => {
  return scene.expectMount(placedFolder('none', 0)).expectMount(placedFolder('none', 1)).expectMount(placedFolder('none', 2));
});

describe('Groups page scene', () => {
  it.effect('announces the loading groups over the stand-in folders', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene.keepPending('groups').expect(STATUS).toHaveText('Loading groups').expect(BUSY).toExist().expect(Locator.tag('a')).toHaveCount(3).expect(Locator.attr('href')).toBeAbsent();
    });
  });

  it.effect('shows the empty groups copy when the page lists none, pointing to the library', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene
        .loaded('groups', NO_GROUPS)
        .expect(
          HtmlLocator.role('heading', {
            name: 'No groups yet',
          }),
        )
        .toExist()
        .expect(
          HtmlLocator.role('link', {
            name: 'Open library',
          }),
        )
        .toHaveAttribute('href', libraryPageHref({}))
        .expect(FACTS)
        .toHaveText('0 groups');
    });
  });

  it.effect('links on to the older groups when more follow', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene
        .loaded('groups', {
          ...ONE_GROUP,
          nextCursor: Option.some(OLDER),
          previousCursor: Option.none(),
        })
        .expectMount(placedFolder('none', 0))
        .expect(
          HtmlLocator.role('link', {
            name: 'Older',
          }),
        )
        .toHaveAttribute('href', groupsPageHref(OLDER));
    });
  });

  it.effect('keeps the page it held, busy and announced, while the older groups load', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene
        .loaded('groups', ONE_GROUP)
        .expectMount(placedFolder('none', 0))
        .props({
          start: {
            cursor: OLDER,
          },
        })
        .keepPending('groups')
        .expect(BUSY)
        .toExist()
        .expect(STATUS)
        .toHaveText('')
        .expect(Locator.inside(BUSY, Locator.attr('href', '/groups/draft/group')))
        .toExist()
        .expect(Locator.attr('inert'))
        .toBeAbsent()
        .expect(FACTS)
        .toHaveText('1 group');
    });
  });

  it.effect('shows why the groups could not be listed', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene
        .loadFailed(
          'groups',
          OperationError.make({
            message: 'Studio could not list the groups',
          }),
        )
        .expect(ALERT)
        .toHaveText('Studio could not list the groups');
    });
  });

  it.effect('draws the first page shown in place and lets a group that joins it rise into place', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene.loaded('groups', ONE_GROUP).expectMount(placedFolder('none', 0)).loaded('groups', TWO_GROUPS).expectMount(placedFolder('rise', 1));
    });
  });

  it.effect('saves itself as never listed, so the page restored after Back and its next answer draw in place', () => {
    return Effect.gen(function* () {
      const { restore } = GroupsPageNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const saved = yield* Schema.decodeUnknownEffect(GroupsPageModel)(
        save(
          {
            isPolling: true,
            listed: 'again',
            zone: Option.none(),
          },
          NEWEST,
        ),
      );

      assert.deepStrictEqual(saved, {
        isPolling: false,
        listed: 'never',
        zone: Option.none(),
      });

      const scene = yield* groupsScene;

      scene
        .given(saved, {
          groups: ONE_GROUP,
        })
        .expectMount(placedFolder('none', 0))
        .loaded('groups', ONE_GROUP)
        .loaded('groups', TWO_GROUPS)
        .expectMount(placedFolder('none', 1));
    });
  });
});
