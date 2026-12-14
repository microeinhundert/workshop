import { Component, Query, Subscription } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { GroupStatus } from '#src/features/generations/client/group-queries.ts';
import { GroupPageEvents, GroupPageMessage, GroupPageModel, resolvedZone } from '#src/pages/groups/group-page/group-page-messages.ts';
import { GENERATING_GROUP } from '#src/pages/groups/group-page/group-page-queries.ts';
import { DeleteGroup, GroupPageNoDeps, RefreshGroup } from '#src/pages/groups/group-page/group-page.ts';
import { VIEWER_ZONE_SUBSCRIPTION } from '#src/shared/client/viewer-zone.ts';
import { CLOSED, ConfirmationSchema } from '#src/shared/model/confirmation.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { group } from '#tests/helpers/group-states.ts';
import { patchedImage } from '#tests/helpers/patched-image.ts';
import { NEW_YORK } from '#tests/helpers/viewer-zone.ts';

/**
 * The group the page addresses.
 */
const ADDRESS = generationRef('draft', 'group');

/**
 * The page's props, addressing {@link ADDRESS}.
 */
const PAGE = {
  route: StudioRoute.Group({
    params: ADDRESS,
    search: {},
  }),
};

/**
 * A saved group that generates.
 */
const GENERATING = group({
  polling: {
    continuePolling: true,
  },
});

/**
 * The key of the Subscription that tells the page its saved group generates.
 */
const FOUND_GENERATING = Subscription.keyOf(GENERATING_GROUP, []);

/**
 * The failure of the lookup, which the page reports.
 */
const FAILURE = OperationError.make({
  message: 'Studio could not load the group',
});

/**
 * What the page reports of {@link FAILURE}.
 */
const FAILED_LOOKUP = GroupPageEvents.FailedLookup({
  failure: 'OperationError',
});

describe('Group page', () => {
  it.effect('keeps the viewer’s time zone once the browser tells it', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story.keepPending('saved').subscription(VIEWER_ZONE_SUBSCRIPTION, resolvedZone(NEW_YORK));

      assert.deepStrictEqual(story.model.zone, Option.some(NEW_YORK));
    });
  });

  it.effect('issues nothing on "Try again" while the failed group loads again', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story
        .loadFailed('saved', FAILURE, {
          waiting: true,
        })
        .emitted(FAILED_LOOKUP)
        .send(GroupPageMessage.ClickedRetry());

      assert.deepStrictEqual(story.pending, []);
    });
  });

  it.effect('loads again the entry of its saved group once the failed group settled', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);
      const retry = RefreshGroup.make(ADDRESS);

      story.loadFailed('saved', FAILURE).emitted(FAILED_LOOKUP).send(GroupPageMessage.ClickedRetry()).expectExact(retry).resolve(RefreshGroup, Component.noop);

      assert.isTrue(Query.invalidatesEntry(retry, GroupStatus, ADDRESS));
    });
  });

  it.effect('deletes the group once confirmed, keeping the dialog while the deletion runs, and leaves for the groups', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story.loaded('saved', group()).send(GroupPageMessage.ClickedDeleteGroup()).send(GroupPageMessage.ClickedConfirmDeleteGroup()).send(GroupPageMessage.KeptGroup()).send(GroupPageMessage.ClickedConfirmDeleteGroup()).expectExact(DeleteGroup.make(ADDRESS));

      assert.deepStrictEqual(story.model.deletion, ConfirmationSchema.cases.Running.make({}));

      story.resolve(DeleteGroup, GroupPageMessage.SucceededDeleteGroup()).emitted(GroupPageEvents.RequestedGroups());

      assert.deepStrictEqual(story.model.deletion, CLOSED);
    });
  });

  it.effect('starts no second deletion when the group is asked to be deleted and confirmed again while its deletion runs', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story
        .loaded('saved', group())
        .send(GroupPageMessage.ClickedDeleteGroup())
        .send(GroupPageMessage.ClickedConfirmDeleteGroup())
        .send(GroupPageMessage.ClickedDeleteGroup())
        .send(GroupPageMessage.ClickedConfirmDeleteGroup())
        .expectExact(DeleteGroup.make(ADDRESS))
        .resolve(DeleteGroup, GroupPageMessage.SucceededDeleteGroup())
        .emitted(GroupPageEvents.RequestedGroups());
    });
  });

  it.effect('shows why the deletion failed in its dialog, which stays open', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story
        .loaded('saved', group())
        .send(GroupPageMessage.ClickedDeleteGroup())
        .send(GroupPageMessage.ClickedConfirmDeleteGroup())
        .resolve(
          DeleteGroup,
          GroupPageMessage.FailedDeleteGroup({
            message: 'Group not found',
          }),
        );

      assert.deepStrictEqual(
        story.model.deletion,
        ConfirmationSchema.cases.Failed.make({
          reason: 'Group not found',
        }),
      );
    });
  });

  it.effect('loads the group again and follows its progress once the user refreshes or the addition submitted', () => {
    return Effect.gen(function* () {
      const refreshed = yield* Story.make(GroupPageNoDeps, PAGE);
      const added = yield* Story.make(GroupPageNoDeps, PAGE);

      refreshed.loaded('saved', group()).send(GroupPageMessage.ClickedRefresh()).expectExact(RefreshGroup.make(ADDRESS)).resolve(RefreshGroup, Component.noop).keepPending('progress');
      added.loaded('saved', group()).send(GroupPageMessage.AddedImages()).expectExact(RefreshGroup.make(ADDRESS)).resolve(RefreshGroup, Component.noop).keepPending('progress');

      assert.deepStrictEqual([refreshed.model.isFollowing, added.model.isFollowing], [true, true]);
    });
  });

  it.effect('follows the progress of a saved group the browser found generating', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story.loaded('saved', GENERATING).subscription(FOUND_GENERATING, GroupPageMessage.FoundGroupGenerating()).keepPending('progress');

      assert.deepStrictEqual([story.model.isFollowing, story.subscriptions], [true, [VIEWER_ZONE_SUBSCRIPTION]]);
    });
  });

  it.effect('refreshes nothing while the group generates', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story.loaded('saved', GENERATING).subscription(FOUND_GENERATING, GroupPageMessage.FoundGroupGenerating()).keepPending('progress').send(GroupPageMessage.ClickedRefresh()).expectNone();
    });
  });

  it.effect('leaves for the groups once a deletion in the viewer emptied the group', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story
        .loaded('saved', group())
        .send(
          GroupPageMessage.DeletedImageViewer({
            emptiedGroup: true,
          }),
        )
        .emitted(GroupPageEvents.RequestedGroups());
    });
  });

  it.effect('stays once a deletion in the viewer left images in the group', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story
        .loaded('saved', group())
        .send(
          GroupPageMessage.DeletedImageViewer({
            emptiedGroup: false,
          }),
        )
        .expectNone();
    });
  });

  it.effect('names in its address the image that took the place of the one it names, and none once the viewer closes', () => {
    return Effect.gen(function* () {
      const route = StudioRoute.Group({
        params: ADDRESS,
        search: {
          image: ImageKeySchema.make('draft-first'),
        },
      });

      const story = yield* Story.make(GroupPageNoDeps, {
        route,
      });

      story
        .loaded('saved', group())
        .send(
          GroupPageMessage.ReplacedImage({
            image: ImageKeySchema.make('draft-newer'),
          }),
        )
        .resolve(patchedImage(route, ImageKeySchema.make('draft-newer')), 'navigated')
        .send(GroupPageMessage.RequestedCloseViewer())
        .resolve(patchedImage(route, undefined), 'navigated');
    });
  });

  it.effect('counts each move and close request of its viewer, and forgets the tile that opened it once its close played out', () => {
    return Effect.gen(function* () {
      const route = StudioRoute.Group({
        params: ADDRESS,
        search: {
          image: ImageKeySchema.make('draft-first'),
        },
      });

      const story = yield* Story.make(GroupPageNoDeps, {
        route,
      });

      story.loaded('saved', group()).send(
        GroupPageMessage.ReplacedImage({
          image: ImageKeySchema.make('draft-newer'),
        }),
      );

      const replaced = story.model.opening;

      story.resolve(patchedImage(route, ImageKeySchema.make('draft-newer')), 'navigated').send(GroupPageMessage.RequestedCloseViewer());

      const closing = story.model.opening;

      story.resolve(patchedImage(route, undefined), 'navigated');

      assert.deepStrictEqual([replaced, closing], [1, 2]);
    });
  });

  it.effect('opens the image at a position, noting its tile and a new opening, and forgets the tile once the close played out', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupPageNoDeps, PAGE);

      story
        .loaded(
          'saved',
          group({
            items: [
              {
                draftId: ADDRESS.draftId,
                error: Option.none(),
                index: 1,
                requestId: ADDRESS.requestId,
                status: 'Ready',
              },
            ],
          }),
        )
        .send(
          GroupPageMessage.OpenedImage({
            index: 0,
          }),
        );

      const opened = [story.model.opening, Option.isSome(story.model.opener)];

      story.resolve(patchedImage(PAGE.route, ImageKeySchema.make('draft-group')), 'navigated').send(GroupPageMessage.ClosedViewer());

      assert.deepStrictEqual([opened, story.model.opener], [[1, true], Option.none()]);
    });
  });

  it.effect('saves for history neither an open delete dialog, nor a deletion in flight, nor the tile that opened the viewer', () => {
    return Effect.gen(function* () {
      const { restore } = GroupPageNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const saved = yield* Schema.decodeUnknownEffect(GroupPageModel)(
        save(
          {
            deletion: ConfirmationSchema.cases.Running.make({}),
            isFollowing: true,
            opener: Option.some({
              image: ImageKeySchema.make('a'),
              isClosing: true,
            }),
            opening: 2,
            shownAt: Option.some(1),
            zone: Option.some(NEW_YORK),
          },
          PAGE,
        ),
      );

      assert.deepStrictEqual(saved, {
        deletion: CLOSED,
        isFollowing: true,
        opener: Option.none(),
        opening: 2,
        shownAt: Option.some(1),
        zone: Option.some(NEW_YORK),
      });
    });
  });
});
