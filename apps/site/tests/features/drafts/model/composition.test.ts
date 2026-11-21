import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Equal, Option, Result, String } from 'effect';

import type { CompositionChanges } from '#src/features/drafts/model/composition.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { draft, image } from '#tests/helpers/complete-draft.ts';

describe('Draft composition', () => {
  it('leaves the original draft unchanged when a revision succeeds', () => {
    const original = draft();

    const revised = original.revise({
      choices: {
        pose: {
          id: 'standing',
        },
      },
    });

    assert.deepStrictEqual(original.choices, {
      pose: {
        id: 'seated',
      },
    });
    assertSuccess(
      Result.map(revised, (composition) => {
        return composition.choices;
      }),
      {
        pose: {
          id: 'standing',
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
        choices: {
          description: String.repeat(10_001)('x'),
        },
      },
      name: 'choices',
    },
  ])('rejects the whole revision when $name validation fails', ({ invalid }) => {
    const revised = draft().revise({
      resolution: '4k',
      ...invalid,
    });

    assert.instanceOf(Option.getOrUndefined(Result.getFailure(revised)), ValidationError);
  });
});
