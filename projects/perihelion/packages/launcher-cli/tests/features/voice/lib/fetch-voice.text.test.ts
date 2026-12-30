import { assert, describe, it } from '@effect/vitest';

import { fetchedText } from '#src/features/voice/lib/fetch-voice.ts';

describe('fetchedText', () => {
  it('names what was downloaded', () => {
    assert.strictEqual(fetchedText(['model.q8.gguf', 'tokenizer.json']), 'fetched model.q8.gguf, tokenizer.json');
  });

  it('says where nothing had to be downloaded', () => {
    assert.strictEqual(fetchedText([]), 'the voice is there already');
  });
});
