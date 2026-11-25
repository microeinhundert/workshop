import { assert, describe, it } from '@effect/vitest';

import { PROMPT_SEGMENT, promptSegments } from '#src/features/results/model/prompt-segments.ts';
import { OUTFIT_REFERENCE, PERSON_REFERENCE, RESULT_REFERENCES, SCENE_REFERENCE } from '#tests/helpers/result-references.ts';

describe('Prompt segments', () => {
  it('turns every tag a prompt cites, bracketed or bare, into its reference', () => {
    const segments = promptSegments('Edit <ref_image_0> with ref_image_1 wearing <ref_image_2>.', RESULT_REFERENCES);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'Edit ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: SCENE_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: ' with ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: PERSON_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: ' wearing ',
      }),
      PROMPT_SEGMENT.Reference({
        reference: OUTFIT_REFERENCE,
      }),
      PROMPT_SEGMENT.Text({
        text: '.',
      }),
    ]);
  });

  it('keeps a tag that names no reference as text', () => {
    const segments = promptSegments('Use <ref_image_7> and ref_image_02.', RESULT_REFERENCES);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'Use ',
      }),
      PROMPT_SEGMENT.Text({
        text: '<ref_image_7>',
      }),
      PROMPT_SEGMENT.Text({
        text: ' and ',
      }),
      PROMPT_SEGMENT.Text({
        text: 'ref_image_02',
      }),
      PROMPT_SEGMENT.Text({
        text: '.',
      }),
    ]);
  });

  it('leaves a prompt without tags as one text', () => {
    const segments = promptSegments('A quiet street at dawn.', RESULT_REFERENCES);

    assert.deepStrictEqual(segments, [
      PROMPT_SEGMENT.Text({
        text: 'A quiet street at dawn.',
      }),
    ]);
  });
});
