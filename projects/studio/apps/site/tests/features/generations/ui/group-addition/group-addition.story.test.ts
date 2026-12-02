import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { BUSY, failedFor, IDLE } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { Effect, Option, Schema } from 'effect';

import { GroupAdditionEvents, GroupAdditionMessage, GroupAdditionModel } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { additionDraft, countField } from '#src/features/generations/ui/group-addition/group-addition-state.ts';
import { AddToGroup, GroupAdditionNoDeps, MintRequestId } from '#src/features/generations/ui/group-addition/group-addition.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The group the addition adds images to.
 */
const GROUP = generationRef('draft', 'group');

/**
 * The request ID minted for the addition's intent.
 */
const MINTED = RequestIdSchema.make('addition');

/**
 * The round of three images submitted under {@link MINTED}.
 */
const ROUND = AddToGroup.make({
  ...GROUP,
  additionRequestId: MINTED,
  count: 3,
});

describe('Group addition', () => {
  it.effect('mints one request ID for the intent and submits every round under it, then closes and tells the page', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupAdditionNoDeps, {
        group: GROUP,
      });

      story
        .send(GroupAdditionMessage.ClickedAddImages())
        .send(
          GroupAdditionMessage.EnteredCount({
            entry: '3',
          }),
        )
        .send(GroupAdditionMessage.SubmittedAddition())
        .expectExact(MintRequestId.make({}))
        .resolve(
          MintRequestId,
          GroupAdditionMessage.CompletedMintRequestId({
            requestId: MINTED,
          }),
        )
        .expectExact(ROUND)
        .resolve(
          AddToGroup,
          GroupAdditionMessage.SucceededAddToGroup({
            submissionRemaining: true,
          }),
        )
        .expectExact(ROUND)
        .resolve(
          AddToGroup,
          GroupAdditionMessage.SucceededAddToGroup({
            submissionRemaining: false,
          }),
        )
        .emitted(GroupAdditionEvents.Added());

      assert.deepStrictEqual([story.model.isOpen, story.model.progress, story.model.requestId], [false, IDLE, Option.none()]);
    });
  });

  it.effect('keeps the dialog, its count and its request ID while a round runs, and retries a failed round under the same ID', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupAdditionNoDeps, {
        group: GROUP,
      });

      story
        .send(GroupAdditionMessage.ClickedAddImages())
        .send(
          GroupAdditionMessage.EnteredCount({
            entry: '3',
          }),
        )
        .send(GroupAdditionMessage.SubmittedAddition())
        .resolve(
          MintRequestId,
          GroupAdditionMessage.CompletedMintRequestId({
            requestId: MINTED,
          }),
        )
        .send(GroupAdditionMessage.RequestedCloseDialog())
        .send(GroupAdditionMessage.SubmittedAddition())
        .send(
          GroupAdditionMessage.SteppedCount({
            step: 1,
          }),
        )
        .expectExact(ROUND);

      assert.deepStrictEqual([story.model.isOpen, story.model.progress, story.model.draft.form.values.count], [true, BUSY, '3']);

      story
        .resolve(
          AddToGroup,
          GroupAdditionMessage.FailedAddToGroup({
            message: 'Studio could not add the images',
          }),
        )
        .send(GroupAdditionMessage.SubmittedAddition())
        .expectExact(ROUND)
        .resolve(
          AddToGroup,
          GroupAdditionMessage.FailedAddToGroup({
            message: 'Studio could not add the images',
          }),
        );

      assert.deepStrictEqual([story.model.isOpen, story.model.progress], [true, failedFor('Studio could not add the images')]);
    });
  });

  it.effect('submits nothing while its count is no valid count, and marks the field invalid', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupAdditionNoDeps, {
        group: GROUP,
      });

      story
        .send(GroupAdditionMessage.ClickedAddImages())
        .send(
          GroupAdditionMessage.EnteredCount({
            entry: 'many',
          }),
        )
        .send(GroupAdditionMessage.SubmittedAddition())
        .expectNone();

      assert.strictEqual(countField(story.model.draft)._tag, 'Invalid');
    });
  });

  it.effect('shows the error of its count once the field was left, not while it is typed in', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(GroupAdditionNoDeps, {
        group: GROUP,
      });

      story.send(GroupAdditionMessage.ClickedAddImages()).send(
        GroupAdditionMessage.EnteredCount({
          entry: '',
        }),
      );

      const typing = countField(story.model.draft)._tag;

      story.send(GroupAdditionMessage.LeftCount());

      assert.deepStrictEqual([typing, countField(story.model.draft)._tag], ['NotValidated', 'Invalid']);
    });
  });

  it.effect('saves itself closed for history, so the next intent mints a request ID of its own', () => {
    return Effect.gen(function* () {
      const { restore } = GroupAdditionNoDeps.definition;
      const save = yield* Effect.fromNullishOr(restore === false ? undefined : restore);

      const saved = yield* Schema.decodeUnknownEffect(GroupAdditionModel)(
        save(
          {
            draft: additionDraft('3', true),
            isOpen: true,
            progress: BUSY,
            requestId: Option.some(MINTED),
          },
          {
            group: GROUP,
          },
        ),
      );

      assert.deepStrictEqual([saved.isOpen, saved.progress, saved.requestId], [false, IDLE, Option.none()]);
    });
  });
});
