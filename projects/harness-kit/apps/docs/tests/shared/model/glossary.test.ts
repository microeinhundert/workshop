import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';

import { glossaryPage, glossaryTerms, termAnchor } from '#src/shared/model/glossary.ts';

/**
 * A glossary as harness-kit writes it: its introduction, then the section of its terms with an avoided-words line and a
 * term without one, then a later section the page does not show.
 */
const GLOSSARY = unindent`
  # harness-kit

  The terms of harness-kit.

  ## Language

  **Package manager**:
  The tool that installs a project's {Node} packages.
  _Avoid_: Installer, npm (for every manager)

  **Policy**:
  One guardrail.

  ## Retired

  **Verdict**:
  What a Decision was called.
`;

describe('glossary', () => {
  it("reads the terms of the glossary's Language section only, each with its definition and the words the docs avoid", () => {
    assert.deepStrictEqual(glossaryTerms(GLOSSARY), [
      {
        avoid: 'Installer, npm (for every manager)',
        definition: "The tool that installs a project's {Node} packages.",
        term: 'Package manager',
      },
      {
        avoid: '',
        definition: 'One guardrail.',
        term: 'Policy',
      },
    ]);
  });

  it('anchors a term at the heading id of its section', () => {
    assert.strictEqual(termAnchor('Package manager'), 'package-manager');
  });

  it.effect('writes the Glossary page, a section per term', () => {
    return Effect.gen(function* () {
      const page = yield* glossaryPage(GLOSSARY);

      assert.strictEqual(page.file, '(guides)/glossary.mdx');
      assert.strictEqual(
        page.text,
        '---\ntitle: "Glossary"\ndescription: "The words the docs use for what harness-kit is made of, each with what it means and the words the docs avoid for it."\n---\n\nThe docs use these words in one sense each. A page links a term to its entry here where it first uses it.\n\n## Package manager\n\nThe tool that installs a project\'s \\{Node\\} packages.\n\nNot to be called: Installer, npm (for every manager).\n\n## Policy\n\nOne guardrail.\n',
      );
    });
  });
});
