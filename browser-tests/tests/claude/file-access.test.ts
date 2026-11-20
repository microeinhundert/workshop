import { assert, describe, it } from '@effect/vitest';

import { decideToolCall } from '#src/claude/file-access.ts';

/**
 * Decides tool calls for a checkout and its scratch folder.
 */
const decide = decideToolCall({ checkout: '/work/repo', scratch: '/tmp/scratch' });

describe('File access', () => {
  it.each([
    { name: 'reading a file of the checkout', target: { file_path: '/work/repo/site/README.md' }, tool: 'Read' },
    { name: 'reading a file of the scratch folder', target: { file_path: '/tmp/scratch/pull-request.diff' }, tool: 'Read' },
    { name: 'searching the checkout without naming a folder', target: {}, tool: 'Grep' },
    { name: 'listing a folder of the checkout', target: { path: '/work/repo/site/src' }, tool: 'Glob' },
    { name: 'writing a file of the scratch folder', target: { file_path: '/tmp/scratch/case.spec.ts' }, tool: 'Write' },
    { name: 'editing a file of the scratch folder', target: { file_path: '/tmp/scratch/case.spec.ts' }, tool: 'Edit' },
  ])('allows $name', ({ target, tool }) => {
    assert.deepStrictEqual(decide(tool, target), { behavior: 'allow' });
  });

  it.each([
    { name: 'writing into the checkout', target: { file_path: '/work/repo/site/src/app/worker.ts' }, tool: 'Write' },
    { name: 'editing a file of the checkout', target: { file_path: '/work/repo/README.md' }, tool: 'Edit' },
    { name: 'writing outside both folders', target: { file_path: '/etc/hosts' }, tool: 'Write' },
    { name: 'leaving the scratch folder by walking up', target: { file_path: '/tmp/scratch/../outside.txt' }, tool: 'Write' },
    { name: 'writing next to the scratch folder under a longer name', target: { file_path: '/tmp/scratch-other/file.txt' }, tool: 'Write' },
    { name: 'writing without naming a file', target: {}, tool: 'Write' },
    { name: 'reading outside both folders', target: { file_path: '/Users/someone/.ssh/id_ed25519' }, tool: 'Read' },
    { name: 'reading a relative path', target: { file_path: 'site/README.md' }, tool: 'Read' },
    { name: 'running a command', target: {}, tool: 'Bash' },
    { name: 'fetching a web page', target: {}, tool: 'WebFetch' },
  ])('denies $name', ({ target, tool }) => {
    assert.strictEqual(decide(tool, target).behavior, 'deny');
  });
});
