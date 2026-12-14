import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { GroupPageEvents, GroupPageMessage } from '#src/pages/groups/group-page/group-page-messages.ts';
import { DeleteGroup, GroupPageNoDeps } from '#src/pages/groups/group-page/group-page.ts';
import { CLOSED, ConfirmationSchema } from '#src/shared/model/confirmation.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { group } from '#tests/helpers/group-states.ts';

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

describe('Group page deleting its group', () => {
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
});
