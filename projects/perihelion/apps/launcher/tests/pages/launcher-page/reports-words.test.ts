import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { REPORTS_LEAVE_OUT, REPORTS_WORDS } from '#src/pages/launcher-page/reports-words.ts';

describe('the words of the reports', () => {
  it('ask with a yes and a no of one rank, and say beside the unanswered question that nothing is sent', () => {
    const { answers, line, title } = REPORTS_WORDS.unasked;

    assert.deepStrictEqual(title, ['Tell us what', 'goes wrong?']);
    assert.deepStrictEqual(Array.map(answers, Struct.get('command')), ['agree', 'decline']);
    assert.deepStrictEqual(Array.map(answers, Struct.get('rank')), ['other', 'other']);
    assert.strictEqual(line, 'Reports are off');
  });

  it('promise word for word what the person consents to', () => {
    assert.strictEqual(Array.join(REPORTS_LEAVE_OUT, ' '), 'We remove your name and address. Your files and screen are never sent.');
  });

  it.each([
    {
      command: 'decline',
      line: 'Reports are on',
      words: REPORTS_WORDS.agreed,
    },
    {
      command: 'agree',
      line: 'Reports are off',
      words: REPORTS_WORDS.declined,
    },
  ])('say after an answer "$line", and offer the other one alone', ({ command, line, words }) => {
    assert.strictEqual(words.line, line);
    assert.strictEqual(Array.join(words.title, ' '), line);
    assert.deepStrictEqual<readonly string[]>(Array.map(words.answers, Struct.get('command')), [command]);
  });
});
