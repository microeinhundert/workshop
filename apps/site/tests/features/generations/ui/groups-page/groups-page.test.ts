// @vitest-environment happy-dom
import { Component } from '@effect/ui';
import { HtmlLocator, HtmlPlay, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { DateTime, Effect, Option, Schema } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupsPageModel, GroupsPageNoDeps } from '#src/features/generations/ui/groups-page/groups-page.ts';
import { groupsPageHref, libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

import topbar from '#src/shared/ui/page-topbar/page-topbar.module.css';

/**
 * A ready group of two images.
 */
const READY_GROUP: ListingPage['generations'][number] = {
  count: 2,
  counts: {
    active: 0,
    deleted: 0,
    failed: 0,
    ready: 2,
    unknown: 0,
  },
  coverRequestId: Option.none(),
  created: DateTime.makeUnsafe(0),
  draftId: DraftIdSchema.make('draft'),
  input: {
    prompt: 'A portrait in a linen suit',
  },
  kind: 'group',
  requestId: RequestIdSchema.make('group'),
  resolution: '1k',
  status: 'Ready',
  viewUrl: '/groups/draft/group',
};

/**
 * A page of one ready group of two images.
 */
const ONE_GROUP: ListingPage = {
  generations: [READY_GROUP],
  nextCursor: Option.none(),
};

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
 * A page that lists no group.
 */
const NO_GROUPS: ListingPage = {
  generations: [],
  nextCursor: Option.none(),
};

/**
 * The groups page with its listing answered by the given fetch.
 */
const groupsPageAnswering = (fetch: Effect.Effect<ListingPage, OperationError>) => {
  return GroupsPageNoDeps.pipe(
    Component.provide(
      ListGroups.toLayer(
        Effect.succeed(() => {
          return fetch;
        }),
      ),
    ),
  );
};

/**
 * The listing's loading announcement.
 */
const STATUS = HtmlLocator.role('status');

/**
 * The listing's failure copy.
 */
const ALERT = HtmlLocator.role('alert');

/**
 * The page header's facts: the groups count.
 */
const FACTS = Locator.attr('class', topbar.facts);

/**
 * The cursor of the page after the shown one.
 */
const OLDER = ListingCursorSchema.make('older');

/**
 * The listing's region while it loads.
 */
const BUSY = Locator.attr('aria-busy', 'true');

/**
 * The page's props: the newest groups.
 */
const NEWEST = {
  start: {},
};

/**
 * A scene of the newest groups with the motion of its three stand-in folders acknowledged.
 */
const groupsScene = Effect.map(HtmlScene.make(GroupsPageNoDeps, NEWEST), (scene) => {
  return scene.expectMount(placedFolder('none', 0)).expectMount(placedFolder('none', 1)).expectMount(placedFolder('none', 2));
});

/**
 * The link to the ready group.
 */
const GROUP_LINK = HtmlLocator.role('link', {
  name: 'Group of 2 images, Jan 1, 1970',
});

layer(TestHost.layer())('Groups page', (it) => {
  it.effect('announces the loading groups over the stand-in folders', () => {
    return Effect.gen(function* () {
      const scene = yield* groupsScene;

      scene.keepPending('groups').expect(STATUS).toHaveText('Loading groups').expect(BUSY).toExist().expect(Locator.tag('a')).toHaveCount(3).expect(Locator.attr('href')).toBeAbsent();
    });
  });

  it.effect('lists the groups its query answers with, linking to each, under the count and its title', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.succeed(ONE_GROUP)), NEWEST);

      yield* play.expect(STATUS).toHaveText('');
      yield* play.expect(GROUP_LINK).toHaveAttribute('href', '/groups/draft/group');
      yield* play.expect(FACTS).toHaveText('1 group');
      yield* play.expect(BUSY).toBeAbsent();
      assert.strictEqual(play.root.head().title, 'Groups');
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
        .toHaveAttribute('href', libraryPageHref(undefined))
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
            listed: 'again',
          },
          NEWEST,
        ),
      );

      assert.deepStrictEqual(saved, {
        listed: 'never',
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

  it.effect('passes every accessibility check, loading, loaded and empty', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(groupsPageAnswering(Effect.never), NEWEST);
      const loaded = yield* ssr(groupsPageAnswering(Effect.succeed(ONE_GROUP)), NEWEST);
      const empty = yield* ssr(groupsPageAnswering(Effect.succeed(NO_GROUPS)), NEWEST);

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container)), ...(yield* accessibilityViolations(empty.container))];

      assert.deepStrictEqual(violations, []);
    });
  });
});
