// @vitest-environment happy-dom
import { Component } from '@effect/ui';
import { HtmlLocator, HtmlPlay } from '@effect/ui/html/testing';
import { Locator, TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { DateTime, Effect, Option } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { GroupsPageNoDeps } from '#src/features/generations/ui/groups-page/groups-page.ts';
import { DraftIdSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * A page of one ready group of two images.
 */
const ONE_GROUP: ListingPage = {
  generations: [
    {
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
    },
  ],
  nextCursor: Option.none(),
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
      yield* play.expect(HtmlLocator.role('link')).toHaveText('A portrait in a linen suit2 images');
      yield* play.expect(Locator.tag('a')).toHaveAttribute('href', '/groups/draft/group');
      yield* play.expect(BUSY).toBeAbsent();
    });
  });

  it.effect('shows the empty groups copy when the page lists none', () => {
    return Effect.gen(function* () {
      const play = yield* HtmlPlay.make(groupsPageAnswering(Effect.succeed(NO_GROUPS)), NEWEST);

      yield* play
        .expect(
          HtmlLocator.role('heading', {
            name: 'No groups yet',
          }),
        )
        .toExist();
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
