import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { brokenLinkViolations } from '#src/features/structure/lib/markdown-links.ts';

/**
 * The tracked paths of the fixture repository.
 */
const PATHS = ['README.md', 'docs/guide.md', 'docs/img/logo.png', 'packages/kit/README.md', 'packages/kit/src/kit.ts'];

/**
 * The paths of the fixture repository that exist on disk without being tracked yet.
 */
const UNTRACKED = ['docs/new.md', 'docs/drafts/a.md'];

/**
 * What the check reads by its options: the endings of the files and the addresses of the repository's own.
 */
const READ = {
  extensions: ['.md'],
  repositoryUrls: ['https://github.com/acme/shop/blob/main'],
};

/**
 * The subjects of the violations found in one Markdown file.
 */
const subjectsIn = (text: string, path = 'docs/guide.md', skipped: readonly string[] = []): readonly string[] => {
  const violations = brokenLinkViolations({
    ...READ,
    files: [
      {
        path,
        text,
      },
    ],
    paths: PATHS,
    skipped,
    untracked: UNTRACKED,
  });

  return Array.map(violations, ({ subject }) => {
    return subject;
  });
};

describe('broken Markdown links', () => {
  it('names the file, the line and the target of a link to a file that does not exist', () => {
    const violations = brokenLinkViolations({
      ...READ,
      files: [{ path: 'docs/guide.md', text: 'Fine: [a](../README.md)\n\nBroken: [b](missing.md)' }],
      paths: PATHS,
      skipped: [],
      untracked: [],
    });

    assert.deepStrictEqual(violations, [
      {
        fix: 'Fix the link or the file name.',
        message: 'docs/guide.md:3 links to missing.md, which does not exist (docs/missing.md).',
        subject: 'docs/guide.md links missing.md',
      },
    ]);
  });

  it('accepts a link to a file or a folder, with a leading ./, an anchor, a query or a title', () => {
    assert.deepStrictEqual(subjectsIn('[a](./img/logo.png) [b](../packages/kit/) [c](../packages/kit/src) [d](../README.md#intro) [e](guide.md?plain=1) [f](../README.md "The readme") [g](<../README.md>)'), []);
  });

  it('resolves the target against the folder of the Markdown file and reads an escaped path', () => {
    assert.deepStrictEqual(subjectsIn('[a](README.md)', 'packages/kit/README.md'), []);
    assert.deepStrictEqual(subjectsIn('[a](../README.md)', 'packages/kit/README.md'), ['packages/kit/README.md links ../README.md']);
    assert.deepStrictEqual(subjectsIn('[a](../../../README.md)'), ['docs/guide.md links ../../../README.md']);
    assert.deepStrictEqual(subjectsIn('[a](img/logo%2Epng)'), []);
  });

  it('skips web links, mail links, anchors and absolute site paths', () => {
    assert.deepStrictEqual(subjectsIn('[a](https://example.com/x) [b](http://example.com) [c](mailto:me@example.com) [d](#top) [e](/docs/x) [f](//example.com/x) [g](<>)'), []);
  });

  it('reads images and reference-style definitions', () => {
    assert.deepStrictEqual(subjectsIn('![logo](img/missing.png)\n\n[ref]: nowhere.md "Title"\n[ok]: guide.md\n[web]: https://example.com'), ['docs/guide.md links img/missing.png', 'docs/guide.md links nowhere.md']);
  });

  it('reads the links and the shown files of HTML tags', () => {
    assert.deepStrictEqual(subjectsIn('<a href="gone.md">x</a> <a class="b" href=\'../README.md\'>y</a>\n<img alt="Logo" src="img/gone.png" /> <img src="img/logo.png">\n<div data-src="none.md"></div> `<a href="code.md">`'), [
      'docs/guide.md links gone.md',
      'docs/guide.md links img/gone.png',
    ]);
  });

  it("reads a web address of the repository's own files from the root, and no address beside it", () => {
    assert.deepStrictEqual(
      subjectsIn('[a](https://github.com/acme/shop/blob/main/README.md#intro) [b](https://github.com/acme/shop/blob/main/docs/gone.md) [c](https://github.com/acme/shop/blob/v1/gone.md) [d](https://github.com/acme/shop/blob/mainline/gone.md)'),
      ['docs/guide.md links https://github.com/acme/shop/blob/main/docs/gone.md'],
    );
  });

  it('reports a label the file does not define, once with its lines, and reads a label in any case', () => {
    const violations = brokenLinkViolations({
      ...READ,
      files: [{ path: 'docs/guide.md', text: '[a][Guide] and [b][gone]\n[c][gone], `[d][code]`, items[0][1] and a note[^1][^2]\n\n[guide]: guide.md' }],
      paths: PATHS,
      skipped: [],
      untracked: [],
    });

    assert.deepStrictEqual(violations, [
      {
        fix: 'Define the label with a line `[<label>]: <target>`, or write the target into the link.',
        message: 'docs/guide.md:1,2 links by the label [gone], which the file does not define.',
        subject: 'docs/guide.md references [gone]',
      },
    ]);
  });

  it('ignores links inside fenced code blocks and inline code', () => {
    const text = unindent`
      \`\`\`md
      [a](fenced.md)
      \`\`\`
      ~~~
      [b](tilde.md)
      ~~~
      Write \`[c](inline.md)\` and \`\`[d](\`x\`.md)\`\` like so.
      [e](after.md)
    `;

    assert.deepStrictEqual(subjectsIn(text), ['docs/guide.md links after.md']);
  });

  it('lists each broken target of a file once, with every line it is on', () => {
    const violations = brokenLinkViolations({
      ...READ,
      files: [{ path: 'docs/guide.md', text: '[a](x.md)\n[b](x.md)\n[c](y.md)' }],
      paths: PATHS,
      skipped: [],
      untracked: [],
    });

    assert.deepStrictEqual(
      Array.map(violations, ({ message }) => {
        return message;
      }),
      ['docs/guide.md:1,2 links to x.md, which does not exist (docs/x.md).', 'docs/guide.md:3 links to y.md, which does not exist (docs/y.md).'],
    );
  });

  it('leaves out files that are not Markdown and the skipped files and folders', () => {
    assert.deepStrictEqual(subjectsIn('[a](missing.md)', 'docs/notes.txt'), []);
    assert.deepStrictEqual(subjectsIn('[a](missing.md)', '.agents/skills/grill-me/SKILL.md', ['.agents/skills/grill-me']), []);
    assert.deepStrictEqual(subjectsIn('[a](missing.md)', '.agents/skills/effect/SKILL.md', ['.agents/skills/grill-me/']), ['.agents/skills/effect/SKILL.md links missing.md']);
  });

  it('says a link to a file that exists on disk but is not tracked needs `git add`, and a folder holding one too', () => {
    const violations = brokenLinkViolations({
      ...READ,
      files: [{ path: 'docs/guide.md', text: '[a](new.md)\n[b](drafts/)' }],
      paths: PATHS,
      skipped: [],
      untracked: UNTRACKED,
    });

    assert.deepStrictEqual(violations, [
      {
        fix: 'Add it with `git add`, since a file git does not track is left out of every commit.',
        message: 'docs/guide.md:1 links to new.md, which exists (docs/new.md) but is not tracked by git.',
        subject: 'docs/guide.md links new.md',
      },
      {
        fix: 'Add it with `git add`, since a file git does not track is left out of every commit.',
        message: 'docs/guide.md:2 links to drafts/, which exists (docs/drafts) but is not tracked by git.',
        subject: 'docs/guide.md links drafts/',
      },
    ]);
  });
});
