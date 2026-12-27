import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { reportsForm } from '#src/pages/launcher-page/launcher-commands.ts';
import { REPORTS_WORDS } from '#src/pages/launcher-page/reports-words.ts';

describe('the words of the reports', () => {
  it('ask with a yes and a no, and say beside the unanswered question that nothing is sent', () => {
    const { answers, line, title } = REPORTS_WORDS.unasked;

    assert.deepStrictEqual(title, ['Tell us what', 'goes wrong?']);
    assert.deepStrictEqual(Array.map(answers, Struct.get('areSent')), [true, false]);
    assert.strictEqual(line, 'Reports are off');
  });

  it.each([
    {
      answer: false,
      line: 'Reports are on',
      words: REPORTS_WORDS.agreed,
    },
    {
      answer: true,
      line: 'Reports are off',
      words: REPORTS_WORDS.declined,
    },
  ])('say after an answer "$line", and offer the other one alone', ({ answer, line, words }) => {
    assert.strictEqual(words.line, line);
    assert.strictEqual(Array.join(words.title, ' '), line);
    assert.deepStrictEqual(Array.map(words.answers, Struct.get('areSent')), [answer]);
  });

  it('go with an answer to the route that keeps it', () => {
    assert.deepStrictEqual(reportsForm(false), {
      fields: {
        areSent: 'false',
      },
      path: '/reports/choice',
    });
  });
});
