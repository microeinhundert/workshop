import { assert, describe, it } from '@effect/vitest';

import { isDocument, ownDocuments } from '#src/shared/lib/own-documents.ts';

describe('Own documents', () => {
  it.each([
    {
      expected: true,
      path: 'docs/tests.md',
    },
    {
      expected: true,
      path: 'content/index.mdx',
    },
    {
      expected: false,
      path: 'src/md.ts',
    },
  ])('answers $expected for $path as a document', ({ expected, path }) => {
    assert.strictEqual(isDocument(path), expected);
  });

  it('keeps the documents the repository wrote', () => {
    const own = {
      path: 'README.md',
      text: '# Kit\n',
    };

    const others = [
      {
        path: '.agents/skills/tdd/SKILL.md',
        text: '# TDD\n',
      },
      {
        path: 'src/kit.ts',
        text: '',
      },
      {
        path: 'skills-lock.json',
        text: '{ "skills": { "tdd": {} } }',
      },
    ];

    assert.deepStrictEqual(ownDocuments([own, ...others]), [own]);
  });
});
