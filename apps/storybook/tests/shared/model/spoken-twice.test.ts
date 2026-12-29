import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { type Spoken, spokenTwice } from '#src/shared/model/spoken-twice.ts';

/**
 * Messages said one after the other with nothing done in between.
 */
const unasked = (words: readonly string[]): readonly Spoken[] => {
  return Array.map(words, (said) => {
    return {
      after: 0,
      words: said,
    };
  });
};

describe('spokenTwice', () => {
  it('names each message once that was said again with nothing done in between, right away or later', () => {
    assert.deepStrictEqual(spokenTwice(unasked(['Saved', 'Saved', 'Closed', 'Saved', 'Open', 'Closed'])), ['"Saved" is read out more than once, with nothing done in between', '"Closed" is read out more than once, with nothing done in between']);
  });

  it('finds nothing where each is said once', () => {
    assert.deepStrictEqual(spokenTwice(unasked(['Saved', 'Closed'])), []);
  });

  it('finds nothing where the same words answer what was done since they were last said', () => {
    assert.deepStrictEqual(
      spokenTwice([
        {
          after: 1,
          words: 'Not allowed',
        },
        {
          after: 2,
          words: 'Not allowed',
        },
      ]),
      [],
    );
  });

  it('names a message said again after its answer, before anything else was done', () => {
    assert.deepStrictEqual(
      spokenTwice([
        {
          after: 1,
          words: 'Saved',
        },
        {
          after: 2,
          words: 'Saved',
        },
        {
          after: 2,
          words: 'Saved',
        },
      ]),
      ['"Saved" is read out more than once, with nothing done in between'],
    );
  });
});
