import { Schema } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { Composition } from '@/features/drafts/model/composition';
import { ValidationError } from '@/shared/model/domain-errors';
import type { CompositionRecord } from '@/shared/model/types';

import { CAPTION, layout } from './helpers/images.ts';

/**
 * Metadata of a stored reference image.
 */
const image = () => {
  return { height: 256, id: 'scene-image', mime: 'image/png', width: 256 };
};

/**
 * Complete draft record with layout, choices and both references.
 */
const record = () => {
  return {
    boxes: layout(),
    choices: { pose: { id: 'seated' } },
    id: 'draft',
    person: { ...image(), id: 'person-image' },
    prompt: CAPTION,
    scene: image(),
  };
};

/**
 * Reads the pose choice out of a draft's free-form choices.
 */
const decodePose = Schema.decodeUnknownSync(Schema.Struct({ pose: Schema.Struct({ id: Schema.String }) }));

/**
 * Pose id currently saved on a draft.
 */
const savedPose = (draftRecord: CompositionRecord) => {
  return decodePose(draftRecord.choices).pose.id;
};

describe('Domain state ownership', () => {
  it('keeps a previously read snapshot stable across a revision', () => {
    const draft = new Composition(record());
    const before = draft.toJSON();
    draft.revise({ choices: { pose: { id: 'standing' } } });
    expect(savedPose(before)).toBe('seated');
  });
});

describe('Atomic draft revisions', () => {
  it.each<readonly [string, Partial<CompositionRecord>]>([
    ['prompt', { prompt: 'short' }],
    ['layout', { boxes: [] }],
    ['choices', { choices: { description: 'x'.repeat(10_001) } }],
    // SAFETY: the object deliberately violates the outfit list type to exercise runtime validation of untrusted updates.
    ['outfits', { outfits: {} as CompositionRecord['outfits'] }],
  ])('retains the entire saved state when %s validation fails', (_name, invalid) => {
    const draft = new Composition(record());
    const before = draft.toJSON();
    expect(draft.revise({ resolution: '4k', ...invalid })).toMatchObject({ failure: expect.any(ValidationError) });
    expect(draft.toJSON()).toStrictEqual(before);
  });
});
