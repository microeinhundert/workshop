import { Result } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { Composition } from '@/features/drafts/model/composition';
import { ReplacementLayout } from '@/features/drafts/model/layout';
import { ReferenceImages } from '@/features/drafts/model/reference-images';
import { Generation } from '@/features/generations/model/generation';
import { ValidationError } from '@/shared/model/domain-errors';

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
 * Views domain JSON through an untyped lens so tests can probe for shared state.
 */
const snapshot = (source: unknown): any => {
  if (source instanceof Composition) {
    return source.toJSON();
  }

  return source;
};

/**
 * Ready generation whose input descends from another draft.
 */
const job = () => {
  return new Generation({
    draft_id: 'draft',
    id: 'request',
    input: { ...record(), parent: { draft_id: 'parent', request_id: 'source' } },
    status: 'Ready',
  });
};

describe('Domain state ownership', () => {
  it('owns the constructor input independently', () => {
    const input = record();
    const draft = new Composition(input);
    input.choices.pose.id = 'changed';
    expect(snapshot(draft).choices.pose.id).toBe('seated');
  });

  it('owns attached image metadata independently', () => {
    const draft = new Composition(record());
    const attachment = image();
    draft.attach('scene', attachment);
    attachment.id = 'changed';
    expect(snapshot(draft).scene.id).toBe('scene-image');
  });

  it('does not expose live state through reference access', () => {
    const draft = new Composition(record());
    expect(() => {
      (draft.references as any).scene.id = 'changed';
    }).toThrow(TypeError);
  });

  it('keeps a previously read snapshot stable across a revision', () => {
    const draft = new Composition(record());
    const before = snapshot(draft);
    draft.revise({ choices: { pose: { id: 'standing' } } });
    expect(before.choices.pose.id).toBe('seated');
  });

  it('owns revised choices independently', () => {
    const draft = new Composition(record());
    const choices = { pose: { id: 'standing' } };
    draft.revise({ choices });
    choices.pose.id = 'changed';
    expect(snapshot(draft).choices.pose.id).toBe('standing');
  });

  it('returns independent generation history boxes', () => {
    const generation = job();
    snapshot(generation.summary()).boxes[0].tgt_bbox[0] = 0;
    expect(generation.summary().boxes).toStrictEqual(layout());
  });

  it('returns independent generation history ancestry', () => {
    const generation = job();
    snapshot(generation.summary()).parent.draft_id = 'changed';
    expect(snapshot(generation.inputSnapshot).parent.draft_id).toBe('parent');
  });

  it('owns provider submission results independently', () => {
    const generation = job();
    const response = { details: { message: 'submitted' }, status: 'Pending' };
    generation.submitted(response);
    response.details.message = 'changed';
    expect(snapshot(generation.toJSON()).details.message).toBe('submitted');
  });

  it('keeps reference ordering stable if the input array changes', () => {
    const input = {
      ...record(),
      references: [{ ...image(), key: 'outfit', purpose: 'outfit' }],
    };

    const references = new ReferenceImages(input);
    input.references.length = 0;
    expect(
      references.mapping().map(({ tag }) => {
        return tag;
      }),
    ).toStrictEqual(['ref_image_0', 'ref_image_1', 'ref_image_2']);
  });

  it('returns independent reference entries', () => {
    const references = new ReferenceImages(record());
    references.entries()[0][1].id = 'changed';
    expect(references.entries()[0][1].id).toBe('scene-image');
  });

  it('keeps compiled layout references stable when source metadata changes', () => {
    const input = {
      ...record(),
      references: [{ ...image(), key: 'outfit', purpose: 'Use the navy coat' }],
    };

    const replacement = Result.getOrThrow(ReplacementLayout.make(input));
    const before = replacement.toPrompt();
    input.references[0].purpose = 'Use the red shirt';
    expect(replacement.toPrompt()).toBe(before);
  });
});

describe('Atomic draft revisions', () => {
  it.each([
    ['prompt', { prompt: 'short' }],
    ['layout', { boxes: [] }],
    ['choices', { choices: { description: 'x'.repeat(10_001) } }],
    ['outfits', { outfits: {} }],
  ])('retains the entire saved state when %s validation fails', (_name, invalid) => {
    const draft = new Composition(record());
    const before = draft.toJSON();
    expect(draft.revise({ resolution: '4k', ...invalid } as any)).toMatchObject({ failure: expect.any(ValidationError) });
    expect(draft.toJSON()).toStrictEqual(before);
  });
});
