import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { ownFiles } from '#src/shared/lib/own-files.ts';

/**
 * The paths of the repository's own files beside a `skills-lock.json` with the given text, where one skill the lock
 * may vendor and one the repository wrote lie next to a module.
 */
const ownPaths = (lock: string): readonly string[] => {
  const files = [
    {
      path: '.agents/skills/effect/SKILL.md',
      text: '# Effect\n',
    },
    {
      path: '.agents/skills/tdd/SKILL.md',
      text: '# TDD\n',
    },
    {
      path: 'packages/kit/src/kit.ts',
      text: '',
    },
    {
      path: 'skills-lock.json',
      text: lock,
    },
  ];

  return Array.map(ownFiles(files), ({ path }) => {
    return path;
  });
};

describe('ownFiles', () => {
  it('leaves out the folders of the skills the lock vendors', () => {
    assert.deepStrictEqual(ownPaths('{ "skills": { "pr": {}, "tdd": {} }, "version": 2 }'), ['.agents/skills/effect/SKILL.md', 'packages/kit/src/kit.ts', 'skills-lock.json']);
  });

  it('keeps every file beside a lock that does not decode', () => {
    assert.deepStrictEqual(ownPaths('not json'), ['.agents/skills/effect/SKILL.md', '.agents/skills/tdd/SKILL.md', 'packages/kit/src/kit.ts', 'skills-lock.json']);
  });
});
