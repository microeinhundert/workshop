import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { groupComposition } from '#src/features/results/model/group-composition.ts';
import { group } from '#tests/helpers/group-states.ts';

/**
 * The prompt a group without a ready image shows, as its saved text names it.
 */
const savedPrompt = (text: string) => {
  return groupComposition(
    group({
      promptDetails: {
        source: 'submitted',
        text,
      },
    }),
    Option.none(),
  ).details.prompt.text;
};

describe('Group composition model', () => {
  it('names the scene and the person where the saved prompt cites their tags', () => {
    assert.strictEqual(savedPrompt('Edit <ref_image_0> (image 1) and place <ref_image_1>.'), 'Edit Scene (image 1) and place Person.');
  });

  it('numbers an additional reference by its image number and reads a bare tag like a bracketed one', () => {
    assert.strictEqual(savedPrompt('Dress ref_image_1 in <ref_image_2>.'), 'Dress Person in Image 3.');
  });

  it('names a layout row by its id, without the brackets', () => {
    assert.strictEqual(savedPrompt('Place <person_1> in its box.'), 'Place person_1 in its box.');
  });

  it('leaves a prompt without tags as saved', () => {
    assert.strictEqual(savedPrompt('A quiet street at dawn.'), 'A quiet street at dawn.');
  });
});
