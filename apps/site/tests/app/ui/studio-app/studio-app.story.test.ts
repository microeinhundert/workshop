import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Effect, Option } from 'effect';

import { StudioAppMessage } from '#src/app/ui/studio-app/studio-app-messages.ts';
import { ReadUndoTime, StudioAppNoDeps, UndoSnapshotRejection } from '#src/app/ui/studio-app/studio-app.ts';
import { SnapshotChoiceSchema } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import { undoRejectionToastId } from '#src/features/snapshots/model/snapshot-undo-toast.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { PRESSED_AT } from '#tests/helpers/snapshot-choice-fixtures.ts';

describe('Studio app story', () => {
  it.effect('leaves a group for the groups once asked', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Group({
          params: generationRef('draft', 'group'),
          search: {},
        }),
      });

      story.send(StudioAppMessage.RequestedGroupsGroupPage()).resolve(
        Router.Push.make({
          route: StudioRoute.Groups(),
        }),
        'navigated',
      );
    });
  });

  it.effect('leaves a result for the library once asked', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Result({
          params: generationRef('draft', 'result'),
        }),
      });

      story.send(StudioAppMessage.RequestedLibraryResultPage()).resolve(
        Router.Push.make({
          route: StudioRoute.Library(),
        }),
        'navigated',
      );
    });
  });

  it.effect('holds the failure of a group it cannot find until the route changes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Group({
          params: generationRef('draft', 'missing'),
          search: {},
        }),
      });

      story.send(
        StudioAppMessage.FailedLookupGroupPage({
          failure: 'NotFoundError',
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.some('NotFoundError'));

      story.send(
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Groups(),
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.none());
    });
  });

  it.effect('holds the failure of a result it cannot load until the route changes', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Result({
          params: generationRef('draft', 'unfinished'),
        }),
      });

      story.send(
        StudioAppMessage.FailedLookupResultPage({
          failure: 'GenerationNotReadyError',
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.some('GenerationNotReadyError'));

      story.send(
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Library(),
        }),
      );
      assert.deepStrictEqual(story.model.failedLookup, Option.none());
    });
  });

  it.effect('takes the rejection of a snapshot back when the Undo button of its toast is pressed', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      story
        .send(
          StudioAppMessage.PressedToastUndo({
            toast: undoRejectionToastId(SnapshotIdSchema.make('commons:7')),
          }),
        )
        .resolve(
          ReadUndoTime.make({
            id: SnapshotIdSchema.make('commons:7'),
            isRejected: false,
          }),
          StudioAppMessage.CompletedReadUndoTime({
            chosenAt: PRESSED_AT,
            id: SnapshotIdSchema.make('commons:7'),
          }),
        )
        .resolve(
          UndoSnapshotRejection.make({
            choice: SnapshotChoiceSchema.cases.Rejection.make({
              chosenAt: PRESSED_AT,
              id: SnapshotIdSchema.make('commons:7'),
              isRejected: false,
            }),
          }),
          StudioAppMessage.SucceededUndoSnapshotRejection(),
        );
    });
  });

  it.effect('runs nothing when the Undo button of another toast is pressed', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      story.send(
        StudioAppMessage.PressedToastUndo({
          toast: 'upload',
        }),
      );
    });
  });

  it.effect('keeps why a rejection could not be taken back until the next undo works', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      story.send(
        StudioAppMessage.FailedUndoSnapshotRejection({
          message: 'Studio could not take the rejection back',
        }),
      );

      const failed = story.model.failedUndo;

      story.send(StudioAppMessage.SucceededUndoSnapshotRejection());

      assert.deepStrictEqual([failed, story.model.failedUndo], [Option.some('Studio could not take the rejection back'), Option.none()]);
    });
  });

  it.effect('keeps why a rejection could not be taken back while only the search of the page changes, and clears it on another path', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(StudioAppNoDeps, {
        route: StudioRoute.Snapshots(),
      });

      story.send(
        StudioAppMessage.FailedUndoSnapshotRejection({
          message: 'Studio could not take the rejection back',
        }),
      );

      story.send(
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Snapshots({
            search: {
              snapshot: SnapshotIdSchema.make('commons:7'),
            },
          }),
        }),
      );

      const kept = story.model.failedUndo;

      story.send(
        StudioAppMessage.ChangedRoute({
          route: StudioRoute.Library(),
        }),
      );

      assert.deepStrictEqual([kept, story.model.failedUndo], [Option.some('Studio could not take the rejection back'), Option.none()]);
    });
  });
});
