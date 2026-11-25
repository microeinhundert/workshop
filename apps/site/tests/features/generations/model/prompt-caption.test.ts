import { assert, describe, it } from '@effect/vitest';
import { Schema, String } from 'effect';

import { captionOf } from '#src/features/generations/model/prompt-caption.ts';

/**
 * Longest caption a prompt gives.
 */
const CAPTION_LENGTH = 80;

/**
 * Prompts up to well past the caption length with text to show.
 */
const Prompt = Schema.String.check(Schema.isMaxLength(200), Schema.isPattern(/\S/u));

describe('Prompt caption', () => {
  it.prop(
    'captions an image with its trimmed prompt, cut short with an ellipsis past the caption length',
    {
      prompt: Prompt,
    },
    ({ prompt }) => {
      const text = String.trim(prompt);
      const caption = captionOf(prompt);
      const kept = String.replace(/…$/u, '')(caption);

      assert.isAtMost(caption.length, CAPTION_LENGTH);
      assert.isTrue(String.startsWith(kept)(text));
      assert.strictEqual(caption === text, text.length <= CAPTION_LENGTH);
    },
  );

  it('captions an image without a prompt to show as a person composition', () => {
    assert.deepStrictEqual([captionOf(undefined), captionOf('   ')], ['Person composition', 'Person composition']);
  });
});
