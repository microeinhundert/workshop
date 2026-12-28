import { assert, describe, it } from '@effect/vitest';
import { Array, String } from 'effect';

import { textCleaner } from '#src/features/reports/lib/clean-text.ts';

/**
 * Cleans texts of a person whose folders are none of those in the texts.
 */
const clean = textCleaner({
  computer: '',
  home: '/Users/ada',
  machine: '',
  person: '',
  user: '',
});

describe('textCleaner, of folders named after people', () => {
  it.each([
    { expected: 'file://~/c.js:3:4', text: 'file:///Users/grace/c.js:3:4' },
    { expected: "open '~/c'", text: "open '/home/grace/c'" },
    { expected: 'path=~%2Fc', text: 'path=%2FUsers%2Fgrace%2Fc' },
    {
      expected: String.String.raw`{"m":"~\nnext"}`,
      text: String.String.raw`{"m":"/Users/grace\nnext"}`,
    },
  ])('puts a sign for the home folder of another person in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it.each([
    { expected: 'open [volume]/e', text: 'open /Volumes/Graces Disk/e' },
    { expected: "stat '[volume]: no such disk", text: "stat '/Volumes/Grace’s Disk': no such disk" },
    { expected: 'file://[volume]/e', text: 'file:///Volumes/Graces%20Disk/e' },
    { expected: '[temporary]/T/d', text: '/private/var/folders/x1/abc_def/T/d' },
    { expected: '[temporary]/T/d', text: '/var/folders/x1/abc_def/T/d' },
  ])('puts a sign for a disk or a temporary folder in "$text"', ({ expected, text }) => {
    assert.strictEqual(clean(text), expected);
  });

  it('leaves the folders of every Mac, and an address on the web that only looks like one', () => {
    Array.forEach(['/Users/Shared/a', '/System/Volumes/Data/a', 'https://cdn.test/home/stage.tar.gz'], (text) => {
      assert.strictEqual(clean(text), text);
    });
  });
});
