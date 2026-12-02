import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Equal, Option, Result } from 'effect';

import type { CompositionChanges } from '#src/features/drafts/model/composition.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { draft, image } from '#tests/helpers/complete-draft.ts';

describe('Draft composition', () => {
  it('leaves the original draft unchanged when a revision succeeds', () => {
    const original = draft();

    const revised = original.requireRevision({
      answers: {
        operation: {
          id: 'add',
          label: 'Add',
        },
      },
    });

    assert.deepStrictEqual(original.answers, {
      generationMode: {
        id: 'walk_through',
        label: 'Walk through',
      },
      operation: {
        id: 'replace',
        label: 'Replace',
      },
    });
    assertSuccess(
      Result.map(revised, (composition) => {
        return composition.answers;
      }),
      {
        generationMode: {
          id: 'walk_through',
          label: 'Walk through',
        },
        operation: {
          id: 'add',
          label: 'Add',
        },
      },
    );
  });

  it('leaves the original draft unchanged when an image is attached', () => {
    const original = draft();

    original.attach('scene', image('changed'));

    assert.strictEqual(original.scene?.id, 'scene-image');
  });

  it('compares drafts with the same fields as equal', () => {
    assert.isTrue(Equal.equals(draft(), draft()));
  });

  it.each<{
    readonly invalid: CompositionChanges;
    readonly name: string;
  }>([
    {
      invalid: {
        prompt: 'short',
      },
      name: 'prompt',
    },
    {
      invalid: {
        boxes: [],
      },
      name: 'layout',
    },
    {
      invalid: {
        answers: {
          pose: {
            id: 'seated',
            label: 'Seated',
          },
        },
      },
      name: 'answer order',
    },
  ])('rejects the whole revision when $name validation fails', ({ invalid }) => {
    const revised = draft().requireRevision({
      resolution: '4k',
      ...invalid,
    });

    assert.instanceOf(revised.pipe(Result.getFailure, Option.getOrUndefined), ValidationError);
  });
});
