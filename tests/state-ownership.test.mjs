import { value } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Composition } from '../worker/domain/composition.ts';
import { Generation } from '../worker/domain/generation.ts';
import { ReferenceImages } from '../worker/domain/reference-images.ts';
import { ReplacementLayout } from '../worker/domain/layout.ts';
import { ValidationError } from '../worker/domain/errors.ts';
import { caption, layout } from './helpers/images.mjs';

const image = () => ({ id: 'scene-image', mime: 'image/png', width: 256, height: 256 });
const record = () => ({
  id: 'draft',
  scene: image(),
  person: { ...image(), id: 'person-image' },
  prompt: caption,
  boxes: layout(),
  choices: { pose: { id: 'seated' } },
});
const job = () =>
  new Generation({
    id: 'request',
    draft_id: 'draft',
    status: 'Ready',
    input: { ...record(), parent: { draft_id: 'parent', request_id: 'source' } },
  });

describe('Domain state ownership', () => {
  it('owns the constructor input independently', () => {
    const input = record();
    const draft = new Composition(input);
    input.choices.pose.id = 'changed';
    assert.equal(draft.toJSON().choices.pose.id, 'seated');
  });

  it('owns attached image metadata independently', () => {
    const draft = new Composition(record());
    const attachment = image();
    draft.attach('scene', attachment);
    attachment.id = 'changed';
    assert.equal(draft.toJSON().scene.id, 'scene-image');
  });

  it('does not expose live state through reference access', () => {
    const draft = new Composition(record());
    assert.throws(() => {
      draft.references.scene.id = 'changed';
    }, TypeError);
  });

  it('keeps a previously read snapshot stable across a revision', () => {
    const draft = new Composition(record());
    const before = draft.toJSON();
    draft.revise({ choices: { pose: { id: 'standing' } } });
    assert.equal(before.choices.pose.id, 'seated');
  });

  it('owns revised choices independently', () => {
    const draft = new Composition(record());
    const choices = { pose: { id: 'standing' } };
    draft.revise({ choices });
    choices.pose.id = 'changed';
    assert.equal(draft.toJSON().choices.pose.id, 'standing');
  });

  it('returns independent generation history boxes', () => {
    const generation = job();
    generation.summary().boxes[0].tgt_bbox[0] = 0;
    assert.deepEqual(generation.summary().boxes, layout());
  });

  it('returns independent generation history ancestry', () => {
    const generation = job();
    generation.summary().parent.draft_id = 'changed';
    assert.equal(generation.inputSnapshot.parent.draft_id, 'parent');
  });

  it('owns provider submission results independently', () => {
    const generation = job();
    const response = { status: 'Pending', details: { message: 'submitted' } };
    generation.submitted(response);
    response.details.message = 'changed';
    assert.equal(generation.toJSON().details.message, 'submitted');
  });

  it('keeps reference ordering stable if the input array changes', () => {
    const input = {
      ...record(),
      references: [{ ...image(), key: 'outfit', purpose: 'outfit' }],
    };
    const references = new ReferenceImages(input);
    input.references.length = 0;
    assert.deepEqual(
      references.mapping().map(({ tag }) => tag),
      ['ref_image_0', 'ref_image_1', 'ref_image_2'],
    );
  });

  it('returns independent reference entries', () => {
    const references = new ReferenceImages(record());
    references.entries()[0][1].id = 'changed';
    assert.equal(references.entries()[0][1].id, 'scene-image');
  });

  it('keeps compiled layout references stable when source metadata changes', () => {
    const input = {
      ...record(),
      references: [{ ...image(), key: 'outfit', purpose: 'Use the navy coat' }],
    };
    const replacement = value(ReplacementLayout.make(input));
    const before = replacement.toPrompt();
    input.references[0].purpose = 'Use the red shirt';
    assert.equal(replacement.toPrompt(), before);
  });
});

describe('Atomic draft revisions', () => {
  for (const [name, invalid] of [
    ['prompt', { prompt: 'short' }],
    ['layout', { boxes: [] }],
    ['choices', { choices: { description: 'x'.repeat(10001) } }],
    ['outfits', { outfits: {} }],
  ]) {
    it(`retains the entire saved state when ${name} validation fails`, () => {
      const draft = new Composition(record());
      const before = draft.toJSON();
      assert.ok(
        draft.revise({ resolution: '4k', ...invalid }).failure instanceof
          ValidationError,
      );
      assert.deepEqual(draft.toJSON(), before);
    });
  }
});
