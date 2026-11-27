// @vitest-environment happy-dom
import { Component } from '@effect/ui';
import { HtmlLocator, HtmlPlay, HtmlScene, ssr } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/accessibility.ts';
import { Motion } from '@studio/ui/primitives/motion/motion.ts';
import { DateTime, Effect, Option } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupsPageNoDeps } from '#src/features/generations/ui/groups-page/groups-page.ts';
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

layer(TestHost.layer())('Groups page', (it) => {
  it.effect('announces the loading groups over the stand-in folders', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.never), NEWEST);

      yield* play.expect(STATUS).toHaveText('Loading groups');
      yield* play.expect(BUSY).toExist();
      yield* play.expect(Locator.tag('a')).toHaveCount(3);
      yield* play.expect(Locator.attr('href')).toBeAbsent();
    });
  });

  it.effect('lists the loaded groups with links to each group', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.succeed(ONE_GROUP)), NEWEST);

      yield* play.expect(STATUS).toHaveText('');
      yield* play
        .expect(
          HtmlLocator.role('link', {
            name: 'Group of 2 images, Jan 1, 1970',
          }),
        )
        .toHaveAttribute('href', '/groups/draft/group');
      yield* play.expect(FACTS).toHaveText('1 group');
      yield* play.expect(BUSY).toBeAbsent();
    });
  });

  it.effect('shows the empty groups copy when the page lists none, pointing to the library', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.succeed(NO_GROUPS)), NEWEST);

      yield* play
        .expect(
          HtmlLocator.role('heading', {
            name: 'No groups yet',
          }),
        )
        .toExist();
      yield* play
        .expect(
          HtmlLocator.role('link', {
            name: 'Open library',
          }),
        )
        .toHaveAttribute('href', libraryPageHref(undefined));
      yield* play.expect(FACTS).toHaveText('0 groups');
    });
  });

  it.effect('links on to the older groups when more follow', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        groupsPageAnswering(
          Effect.succeed({
            ...ONE_GROUP,
            nextCursor: Option.some(OLDER),
          }),
        ),
        NEWEST,
      );

      yield* play
        .expect(
          HtmlLocator.role('link', {
            name: 'Older',
          }),
        )
        .toHaveAttribute('href', groupsPageHref(OLDER));
    });
  });

  it.effect('draws the first page shown in place and lets a group that joins it rise into place', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(GroupsPageNoDeps, NEWEST);

      scene.expectMount(placedFolder('none', 0)).expectMount(placedFolder('none', 1)).expectMount(placedFolder('none', 2)).loaded('groups', ONE_GROUP).expectMount(placedFolder('none', 0)).loaded('groups', TWO_GROUPS).expectMount(placedFolder('rise', 1));
    });
  });

  it.effect('passes every accessibility check, loading and loaded', () => {
    return Effect.gen(function* () {
      const loading = yield* ssr(groupsPageAnswering(Effect.never), NEWEST);
      const loaded = yield* ssr(groupsPageAnswering(Effect.succeed(ONE_GROUP)), NEWEST);
      const empty = yield* ssr(groupsPageAnswering(Effect.succeed(NO_GROUPS)), NEWEST);

      const violations = [...(yield* accessibilityViolations(loading.container)), ...(yield* accessibilityViolations(loaded.container)), ...(yield* accessibilityViolations(empty.container))];

      assert.deepStrictEqual(violations, []);
    });
  });

  it.effect('shows why the groups could not be listed', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(
        groupsPageAnswering(
          Effect.fail(
            OperationError.make({
              message: 'Studio could not list the groups',
            }),
          ),
        ),
        NEWEST,
      );

      yield* play.expect(ALERT).toHaveText('Studio could not list the groups');
    });
  });

  it.effect('titles itself Groups', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.succeed(NO_GROUPS)), NEWEST);

      assert.strictEqual(play.root.head().title, 'Groups');
    });
  });
});
