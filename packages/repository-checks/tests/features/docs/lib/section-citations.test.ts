import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { hasHeading, linkedDocument, quotedSections, sectionAnchors, sectionCitations, sectionLinks } from '#src/features/docs/lib/section-citations.ts';

describe('Section citations', () => {
  it('names the anchor of each heading as GitHub does, and each explicit anchor, leaving out the headings of a code block', () => {
    const anchors = sectionAnchors(unindent`
      # The \`check\` command: what it runs

      ## Releasing [the kit](../README.md)

      ## Tests

      ## Tests

      ~~~md
      # Not a heading
      ~~~

      <a id="saved-work"></a>
    `);

    assert.deepStrictEqual(anchors, ['the-check-command-what-it-runs', 'releasing-the-kit', 'tests', 'tests-1', 'saved-work']);
  });

  it('finds the links to a section of a document, leaving out links in code and links without an anchor or to a site', () => {
    const links = sectionLinks(unindent`
      Read [the tests](handbook/conventions.md#tests) and [below](#releasing).

      Not \`[code](handbook/conventions.md#code)\`, [a page](handbook/conventions.md) or [a site](https://example.com/a.md#top).

      ~~~md
      [fenced](handbook/conventions.md#fenced)
      ~~~
    `);

    assert.deepStrictEqual(links, [
      {
        anchor: 'tests',
        line: 1,
        target: 'handbook/conventions.md',
      },
      {
        anchor: 'releasing',
        line: 1,
        target: '',
      },
    ]);
  });

  it('finds the citations of a section in code, leaving out a path inside a URL, inside another path or relative to a folder', () => {
    const citations = sectionCitations(unindent`
      // The rule of handbook/conventions.md#tests applies.
      const url = 'https://github.com/owner/repo/blob/main/README.md#intro';
      const nested = '../SKILL.md#router';
      // See kit/AGENTS.md#adding-a-rule.
    `);

    assert.deepStrictEqual(citations, [
      {
        anchor: 'tests',
        line: 1,
        target: 'handbook/conventions.md',
      },
      {
        anchor: 'adding-a-rule',
        line: 4,
        target: 'kit/AGENTS.md',
      },
    ]);
  });

  it('finds the quotations right after a document, linked or named, and those alone in parentheses', () => {
    const quoted = quotedSections(unindent`
      Read [the kit](kit/README.md), "Usage", and \`kit/AGENTS.md\` ("Tests").

      It holds here too ("Releasing"), but not ("in passing").
    `);

    assert.deepStrictEqual(quoted, [
      {
        isLink: true,
        line: 1,
        section: 'Usage',
        target: 'kit/README.md',
      },
      {
        isLink: false,
        line: 1,
        section: 'Tests',
        target: 'kit/AGENTS.md',
      },
      {
        isLink: true,
        line: 1,
        section: 'Tests',
        target: '',
      },
      {
        isLink: true,
        line: 3,
        section: 'Releasing',
        target: '',
      },
    ]);
  });

  it('knows a heading by its text, whatever its case and markup', () => {
    const text = '# Kit\n\n## The `check` command\n';

    assert.deepStrictEqual([hasHeading(text, 'the check command'), hasHeading(text, 'check')], [true, false]);
  });

  it('resolves a link against the folder of the document that holds it, and an empty target to the document itself', () => {
    assert.deepStrictEqual([linkedDocument('kit/README.md', '../handbook/conventions.md'), linkedDocument('kit/README.md', './AGENTS.md'), linkedDocument('README.md', '')], ['handbook/conventions.md', 'kit/AGENTS.md', 'README.md']);
  });
});
