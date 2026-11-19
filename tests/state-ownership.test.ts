import { Array, DateTime, Equal, Option, Result, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { Composition, type CompositionChanges } from '@/features/drafts/model/composition';
import { requireReplacementLayout } from '@/features/drafts/model/layout';
import { referenceImagesOf } from '@/features/drafts/model/reference-images';
import { Generation } from '@/features/generations/model/generation';
import { ValidationError } from '@/shared/model/domain-errors';
import { IdentifierSchema } from '@/shared/model/identity';

import { CAPTION, layout } from './helpers/images.ts';

/**
 * Metadata of a stored reference image.
 */
const image = (id: string) => {
  return { height: 256, id, mime: 'image/png', width: 256 };
};

/**
 * Complete draft with layout, choices and both references.
 */
const draft = () => {
  return Composition.make({
    boxes: layout(),
    choices: { pose: { id: 'seated' } },
    id: IdentifierSchema.make('draft'),
    outfits: [],
    parent: null,
    person: image('person-image'),
    prompt: CAPTION,
    references: [],
    resolution: '2k',
    revision_pending: false,
    scene: image('scene-image'),
    updated: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'),
  });
};

/**
 * Replacement layout compiled from the complete draft.
 */
const replacementLayout = () => {
  return Result.getOrThrow(requireReplacementLayout(draft()));
};

/**
 * Generation submitted from the complete draft.
 */
const generation = () => {
  const { snapshot } = Result.getOrThrow(draft().generationInput());

  return Generation.make({
    created: DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'),
    draft_id: IdentifierSchema.make('draft'),
    id: IdentifierSchema.make('request'),
    input: snapshot,
    resolution: '2k',
    status: 'Pending',
  });
};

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

  it('leaves the original generation unchanged when the provider answers', () => {
    const original = generation();
    const observed = original.observe({ progress: 0.5, status: 'Ready' });
    expect([original.status, observed.status]).toStrictEqual(['Pending', 'Ready']);
  });

  it('orders the scene and person ahead of optional references', () => {
    const { person, scene } = draft();
    const references = referenceImagesOf({ person, references: [{ ...image('outfit-image'), key: 'outfit', purpose: 'outfit' }], scene });

    expect(
      Array.map(references.mapping(), ({ tag }) => {
        return tag;
      }),
    ).toStrictEqual(['ref_image_0', 'ref_image_1', 'ref_image_2']);
  });

  it('renders the same provider prompt from the saved layout every time', () => {
    expect(replacementLayout().toPrompt()).toBe(replacementLayout().toPrompt());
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
