import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { textCleaner } from '#src/features/reports/lib/clean-text.ts';

/**
 * Cleans texts of a person whose names need an encoding in an address.
 */
const clean = textCleaner({
  home: '/Users/zoë kay',
  machine: 'Zoes-Studio.local',
  user: 'zoë kay',
});

describe('textCleaner', () => {
  it.each([
    { expected: 'open ~/Library/x', text: 'open /Users/zoë kay/Library/x' },
    { expected: 'open "~"', text: 'open "/Users/zoë kay"' },
    { expected: 'file://~/a.js:3:4', text: 'file:///Users/zo%C3%AB%20kay/a.js:3:4' },
    { expected: 'file://~/a.js', text: 'file:///Users/zo%c3%ab kay/a.js' },
    { expected: 'path=~%2Fa', text: 'path=%2FUsers%2Fzo%C3%AB%20kay%2Fa' },
    { expected: '/System/Volumes/Data~/a', text: '/System/Volumes/Data/USERS/Zoë Kay/a' },
    {
      expected: 'open ~/a',
      text: `open ${pipe('/Users/zoë kay', String.normalize('NFD'))}/a`,
    },
  ])('puts a sign for the home folder in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([
    { expected: 'owned by [user]', text: 'owned by zoë kay' },
    { expected: 'ps: [user]/12', text: 'ps: Zoë%20Kay/12' },
    { expected: 'getaddrinfo [machine]', text: 'getaddrinfo Zoes-Studio.local' },
    { expected: 'on [machine] now', text: 'on zoes-studio now' },
  ])('puts a sign for a name in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([
    { expected: 'GET https://cdn.test/a.tar.gz failed', text: 'GET https://cdn.test/a.tar.gz?token=1&b=2 failed' },
    { expected: '(https://cdn.test/a)', text: '(https://cdn.test/a#part)' },
    { expected: 'https://cdn.test/a', text: 'https://me:secret@cdn.test/a' },
  ])('takes what may be secret out of the address in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([
    { expected: 'connect [address]:5432', text: 'connect 192.168.1.5:5432' },
    { expected: 'from [address] on en0', text: 'from fe80::1c2:3ff on en0' },
    { expected: 'at ::ffff:[address].', text: 'at ::ffff:10.0.0.7.' },
  ])('puts a sign for the address of a machine in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([{ text: 'connect ECONNREFUSED 127.0.0.1:30020' }, { text: 'listening on ::1' }, { text: 'at 12:34:56' }, { text: 'index.js:10:5' }, { text: 'stage 1.4.0' }, { text: 'zoë kaya' }, { text: '/Users/shared/a' }])(
    'leaves "$text" as it is',
    ({ text }) => {
      assert.strictEqual(clean(text), text);
    },
  );

  it('leaves a text as it is for a machine and a person without a name', () => {
    const cleanNothing = textCleaner({
      home: '',
      machine: 'localhost',
      user: '',
    });

    assert.strictEqual(cleanNothing('localhost and a, b'), 'localhost and a, b');
  });
});
