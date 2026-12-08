import { Component, Query, Subscription } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { ListGroups } from '#src/features/generations/client/listing-queries.ts';
import { GroupsPageMessage, resolvedZone } from '#src/pages/groups/groups-page/groups-page-messages.ts';
import { FOLLOWING_GROUPS } from '#src/pages/groups/groups-page/groups-page-queries.ts';
import { GroupsPageNoDeps, PollGroups, RetryGroups } from '#src/pages/groups/groups-page/groups-page.ts';
import { VIEWER_ZONE_SUBSCRIPTION } from '#src/shared/client/viewer-zone.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { NEWEST, ONE_GROUP } from '#tests/helpers/groups-page-fixtures.ts';
import { groupCard } from '#tests/helpers/listing-cards.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

/**
 * The failure of the listing.
 */
const FAILURE = OperationError.make({
  message: 'Studio could not list the groups',
});

/**
 * A page of one group that generates and one that is ready.
 */
const ONE_GENERATING = {
  generations: [groupCard('generating', 2), groupCard('ready')],
  nextCursor: Option.none(),
  previousCursor: Option.none(),
};

/**
 * The key of the Subscription that follows the groups that generate.
 */
const FOLLOWING = Subscription.keyOf(FOLLOWING_GROUPS, []);

describe('Groups page story', () => {
  it.effect('keeps the viewer’s time zone once the browser tells it', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);

      story.keepPending('groups').subscription(VIEWER_ZONE_SUBSCRIPTION, resolvedZone(NEW_YORK));

      assert.deepStrictEqual(story.model.zone, Option.some(NEW_YORK));
    });
  });

  it.effect('follows the groups of its page while one generates, and none once all settled', () => {
    return Effect.gen(function* () {
      const generating = yield* Story.make(GroupsPageNoDeps, NEWEST);
      const settled = yield* Story.make(GroupsPageNoDeps, NEWEST);

      generating.loaded('groups', ONE_GENERATING);
      settled.loaded('groups', ONE_GROUP);

      assert.deepStrictEqual([generating.subscriptions, settled.subscriptions], [[VIEWER_ZONE_SUBSCRIPTION, FOLLOWING], [VIEWER_ZONE_SUBSCRIPTION]]);
    });
  });

  it.effect('polls only the groups that generate when it hears the following, and no other round while one runs', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);

      story
        .loaded('groups', ONE_GENERATING)
        .subscription(FOLLOWING, GroupsPageMessage.TickedGroupsFollow())
        .expectExact(
          PollGroups.make({
            groups: [generationRef('draft', 'generating')],
            start: NEWEST.start,
          }),
        )
        .subscription(FOLLOWING, GroupsPageMessage.TickedGroupsFollow());

      assert.deepStrictEqual([story.model.isPolling, story.pending.length], [true, 1]);

      story.resolve(PollGroups, GroupsPageMessage.CompletedPollGroups());
    });
  });

  it.effect('listens for the following again once its poll ended, which loads the listing again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);

      const polling = PollGroups.make({
        groups: [generationRef('draft', 'generating')],
        start: NEWEST.start,
      });

      story.loaded('groups', ONE_GENERATING).subscription(FOLLOWING, GroupsPageMessage.TickedGroupsFollow()).resolve(PollGroups, GroupsPageMessage.CompletedPollGroups());

      assert.deepStrictEqual([story.model.isPolling, Query.invalidatesEntry(polling, ListGroups, NEWEST.start)], [false, true]);
    });
  });

  it.effect('polls nothing while its listing loads again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);

      story
        .loaded('groups', ONE_GENERATING, {
          waiting: true,
        })
        .subscription(FOLLOWING, GroupsPageMessage.TickedGroupsFollow())
        .expectNone();
    });
  });

  it.effect('follows nothing once its listing failed after it showed a group that generates, so "Try again" is not retried by the poll', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);

      story.loaded('groups', ONE_GENERATING).loadFailed('groups', FAILURE);

      assert.deepStrictEqual(story.subscriptions, [VIEWER_ZONE_SUBSCRIPTION]);
    });
  });

  it.effect('issues nothing on "Try again" while the failed listing loads again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);

      story
        .loadFailed('groups', FAILURE, {
          waiting: true,
        })
        .send(GroupsPageMessage.ClickedRetry());

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('loads the entry of the listing it shows again on "Try again" once the failed listing settled', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupsPageNoDeps, NEWEST);
      const retry = RetryGroups.make(NEWEST.start);

      story.loadFailed('groups', FAILURE).send(GroupsPageMessage.ClickedRetry()).expectExact(retry).resolve(RetryGroups, Component.noop);

      assert.isTrue(Query.invalidatesEntry(retry, ListGroups, NEWEST.start));
    });
  });
});
