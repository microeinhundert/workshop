// @vitest-environment happy-dom

import { Form, FormEvents } from '@effect/ui-kit';
import { HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { Effect } from 'effect';

import { GroupAdditionMessage } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { AddToGroup, GroupAdditionNoDeps, MintRequestId } from '#src/features/generations/ui/group-addition/group-addition.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The submit of the dialog's form, as the kit's `Form` emits it.
 */
const SUBMITTED = FormEvents.Submitted({
  entries: [],
  fields: {},
});

/**
 * The group the addition adds images to.
 */
const GROUP = generationRef('draft', 'group');

/**
 * A scene of the addition of a group, its dialog opened.
 */
const openedAddition = Effect.gen(function* () {
  const scene = yield* HtmlScene.make(GroupAdditionNoDeps, {
    group: GROUP,
  });

  return scene.click(Locator.attr('id', 'add-images')).expectMount(
    InertPage({
      open: true,
    }),
  );
});

describe('Group addition scene', () => {
  it.effect('mints the request ID of its intent when the form of the dialog submits a valid count', () => {
    return Effect.gen(function* () {
      const scene = yield* openedAddition;

      scene
        .childEmit(Form, SUBMITTED)
        .expectExact(MintRequestId.make({}))
        .resolve(
          MintRequestId,
          GroupAdditionMessage.CompletedMintRequestId({
            requestId: RequestIdSchema.make('addition'),
          }),
        )
        .expectExact(
          AddToGroup.make({
            ...GROUP,
            additionRequestId: RequestIdSchema.make('addition'),
            count: 1,
          }),
        )
        .resolve(
          AddToGroup,
          GroupAdditionMessage.FailedAddToGroup({
            message: 'Studio could not add the images',
          }),
        );
    });
  });

  it.effect('runs nothing when the form of the dialog submits a count that is no valid one', () => {
    return Effect.gen(function* () {
      const scene = yield* openedAddition;

      scene.type(Locator.attr('id', 'addition-count'), 'many').childEmit(Form, SUBMITTED).expectNone();
    });
  });
});
