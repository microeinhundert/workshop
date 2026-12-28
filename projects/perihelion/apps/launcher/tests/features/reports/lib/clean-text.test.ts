import { assert, describe, it } from '@effect/vitest';
import { pipe, String } from 'effect';

import { textCleaner } from '#src/features/reports/lib/clean-text.ts';

/**
 * Cleans texts of a person whose names need an encoding in an address.
 */
const clean = textCleaner({
  computer: '',
  home: '/Users/zoë kay',
  machine: 'Zoes-Studio.local',
  person: '',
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
    {
      expected: String.String.raw`{"m":"owner\n[user]"}`,
      text: String.String.raw`{"m":"owner\nzoë kay"}`,
    },
    {
      expected: String.String.raw`{"m":"at\t[machine]"}`,
      text: String.String.raw`{"m":"at\tZoes-Studio"}`,
    },
    {
      expected: String.String.raw`{"m":"to\n[address]"}`,
      text: String.String.raw`{"m":"to\n192.168.1.5"}`,
    },
    {
      expected: String.String.raw`{"m":"to\u2028[address]"}`,
      text: String.String.raw`{"m":"to\u2028fe80::1c2:3"}`,
    },
    { expected: '\u001B[31m[user]', text: '\u001B[31mzoë kay' },
    { expected: '\u001B[1;31m[address]', text: '\u001B[1;31m10.0.0.7' },
    { expected: '\u001B[K[user]', text: '\u001B[Kzoë kay' },
    { expected: '\u001B[2K[address]', text: '\u001B[2K192.168.1.5' },
    { expected: '\u001B[4:3m[user]', text: '\u001B[4:3mzoë kay' },
    {
      expected: String.String.raw`\u001b[31m[user]`,
      text: String.String.raw`\u001b[31mzoë kay`,
    },
    {
      expected: String.String.raw`\x0A[user]`,
      text: String.String.raw`\x0Azoë kay`,
    },
    { expected: 'to%250A[machine]', text: 'to%250AZoes-Studio' },
    { expected: 'to%0A[address]', text: 'to%0A10.0.0.7' },
    { expected: 'peer:[address]', text: 'peer:fe80::1c2:3' },
  ])('finds what stands behind the letter of an escape in "$text"', ({ expected, text }) => {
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
    { expected: 'from [address]', text: 'from 2a02:8071:b783::1c2b:7788' },
    { expected: 'from [[address]]:443', text: 'from [2c0f:f248::9]:443' },
  ])('puts a sign for the address of a machine in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([{ text: 'connect ECONNREFUSED 127.0.0.1:30020' }, { text: 'listening on ::1' }, { text: 'at 12:34:56' }, { text: 'index.js:10:5' }, { text: 'stage 1.4.0' }, { text: '/Users/shared/a' }])('leaves "$text" as it is', ({ text }) => {
    assert.strictEqual(clean(text), text);
  });

  it('leaves a text as it is for a machine and a person without a name', () => {
    const cleanNothing = textCleaner({
      computer: '',
      home: '',
      machine: 'localhost',
      person: '',
      user: '',
    });

    assert.strictEqual(cleanNothing('localhost and a, b'), 'localhost and a, b');
  });
});
