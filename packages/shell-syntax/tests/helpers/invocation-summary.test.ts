import { assert, describe, it } from '@effect/vitest';

import { argvsOf, summarize } from '#tests/helpers/invocation-summary.ts';

describe('invocation summary', () => {
  it('summarizes each invocation by its command line, its folder and its wrappers', () => {
    assert.deepStrictEqual(summarize('cd /tmp && sudo ls -la | wc -l'), [
      {
        command: 'cd /tmp',
        cwd: '/work/repo',
        wrappers: [],
      },
      {
        command: 'ls -la | wc -l',
        cwd: '/tmp',
        wrappers: ['command: sudo'],
      },
    ]);
  });

  it('marks a folder the walk cannot tell with ?', () => {
    assert.deepStrictEqual(summarize('ssh host ls'), [
      {
        command: 'ls',
        cwd: '?',
        wrappers: ['script: ssh host'],
      },
    ]);
  });

  it('lists the words of each command of a pipe', () => {
    assert.deepStrictEqual(argvsOf('ls -la | wc -l'), [
      ['ls', '-la'],
      ['wc', '-l'],
    ]);
  });
});
