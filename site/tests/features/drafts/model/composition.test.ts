import { Equal, Option, Result, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { draft, image } from '#tests/helpers/complete-draft.ts';
import type { CompositionChanges } from '@/features/drafts/model/composition';
import { ValidationError } from '@/shared/model/studio-failures';

describe('Immutable domain state', () => {
  it('leaves the original draft unchanged when a revision succeeds', () => {
    const original = draft();
    const revised = Result.getOrThrow(original.revise({ choices: { pose: { id: 'standing' } } }));
    expect([original.choices, revised.choices]).toStrictEqual([{ pose: { id: 'seated' } }, { pose: { id: 'standing' } }]);
  });

  it('leaves the original draft unchanged when an image is attached', () => {
    const original = draft();
    original.attach('scene', image('changed'));
    expect(original.scene?.id).toBe('scene-image');
  });

  it('compares drafts with the same fields as equal', () => {
    expect(Equal.equals(draft(), draft())).toBe(true);
  });
});

describe('Atomic draft revisions', () => {
  it.each<readonly [string, CompositionChanges]>([
    ['prompt', { prompt: 'short' }],
    ['layout', { boxes: [] }],
    ['choices', { choices: { description: String.repeat(10_001)('x') } }],
  ])('rejects the whole revision when %s validation fails', (_name, invalid) => {
    expect(Option.getOrUndefined(Result.getFailure(draft().revise({ resolution: '4k', ...invalid })))).toBeInstanceOf(ValidationError);
  });
});
