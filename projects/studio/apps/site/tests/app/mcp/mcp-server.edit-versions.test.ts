import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import type { WireArguments } from '@microeinhundert/test-kit/shared/lib/wire.ts';
import { Array, Effect } from 'effect';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { editArguments, editedCompletion } from '#tests/helpers/follow-up-edits.ts';
import { storedFormOf } from '#tests/helpers/image-inspection.ts';
import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Failure message of a generation whose prompt was not revised for the fresh version.
 */
const REVISE_PROMPT = 'Save the complete revised composition prompt before generating this fresh version';

/**
 * Revises a follow-up draft and submits it as a fresh version.
 */
const generateVersion = Effect.fn('generateVersion')(function* (fixture: Studio, childRef: WireRef, update: WireArguments) {
  yield* fixture.tool('compose_update', {
    draftId: childRef.draftId,
    ...update,
  });
  yield* fixture.tool('compose_generate', childRef);

  return childRef;
});

describe('Follow-up versions', () => {
  it.effect('requires a revised prompt before generating a fresh version', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      const failure = yield* fixture.toolError('compose_generate', {
        draftId: child.id,
        requestId: 'edit-1',
      });

      assert.strictEqual(failure.message, REVISE_PROMPT);
    });
  });

  it.effect.each<{
    readonly index: number;
    readonly label: string;
    readonly role: keyof Studio['images'];
  }>([
    {
      index: 0,
      label: 'scene',
      role: 'scene',
    },
    {
      index: 1,
      label: 'identity',
      role: 'person',
    },
  ])('sends the original $label to BFL for a fresh version', ({ index, role }) => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      yield* generateVersion(
        fixture,
        {
          draftId: child.id,
          requestId: 'edit-1',
        },
        {
          boxes: layout(),
          prompt: CAPTION,
        },
      );

      const sent = yield* submission(fixture, 'last');
      const stored = yield* storedFormOf(fixture.images[role]);

      assertSome(Array.get(sent.images, index), stored);
    });
  });

  it.effect('sends the complete revised prompt for the fresh version', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;
      const revised = `${CAPTION} Her straight hair reaches her knees.`;

      yield* generateVersion(
        fixture,
        {
          draftId: child.id,
          requestId: 'fresh-1',
        },
        {
          prompt: revised,
        },
      );

      const sent = yield* submission(fixture, 'last');
      assert.include(sent.prompt, revised);
    });
  });

  it.effect('keeps original references across repeated prompt revisions', () => {
    return Effect.gen(function* () {
      const { child, draft, fixture } = yield* editedCompletion;

      const childRef = yield* generateVersion(
        fixture,
        {
          draftId: child.id,
          requestId: 'fresh-1',
        },
        {
          prompt: `${CAPTION} Her hair reaches her knees.`,
        },
      );

      yield* fixture.tool('compose_poll', childRef);

      const grandchild = yield* fixture.tool('compose_edit', editArguments(childRef));

      assert.deepStrictEqual(grandchild.scene, draft.scene);
    });
  });

  it.effect('does not submit a paid job before the revised prompt is saved', () => {
    return Effect.gen(function* () {
      const { child, fixture } = yield* editedCompletion;

      yield* fixture.call('compose_generate', {
        draftId: child.id,
        requestId: 'blocked',
      });

      const submissions = yield* fixture.submissions;
      assert.lengthOf(submissions, 1);
    });
  });
});
