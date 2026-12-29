import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Effect, pipe, Result, String } from 'effect';

import { GlossaryUnreadable } from '#src/shared/model/glossary-failures.ts';
import { glossaryPage, requirePublishedTerms, termAnchor } from '#src/shared/model/glossary.ts';

/**
 * A glossary as a project writes it: its introduction, then the section of its terms, in groups, with
 * a term of each kind, and then a section the page does not show.
 */
const GLOSSARY = unindent`
  # Atlas

  The terms of Atlas.

  ## Language

  ### Checking

  **Policy**:
  One guardrail, whose answer is a **Decision** about \`{files}\`.
  _Avoid_: Hook, rule

  The kit builds it from an entry.

  **Check**:
  What runs {once}.
  _In the docs_: with a capital

  ### Building

  **Baker**:
  What builds the kit.
  _Avoid_: Builder
  _In the docs_: left out

  ## Relationships

  **Verdict**:
  What a Decision was called.
`;

describe('Glossary', () => {
  it('publishes the terms of the Language section in alphabetical order, without the ones a contributor alone needs', () => {
    assertSuccess(requirePublishedTerms(GLOSSARY), [
      {
        definition: 'What runs {once}.',
        name: 'Check',
        place: 'with a capital',
      },
      {
        definition: 'One guardrail, whose answer is a **Decision** about `{files}`.',
        name: 'Policy',
        place: 'published',
      },
    ]);
  });

  it('refuses a place in the docs it does not know, naming the term and the places there are', () => {
    const glossary = '## Language\n\n**Policy**:\nOne guardrail.\n_In the docs_: hidden\n';

    assertFailure(
      requirePublishedTerms(glossary),
      GlossaryUnreadable.make({
        message: 'GLOSSARY.md gives the term Policy the line "_In the docs_: hidden". Write "left out" or "with a capital" there, or leave the line out to publish the term.',
      }),
    );
  });

  it('anchors a term at the heading id of its section', () => {
    assert.strictEqual(termAnchor('Package manager'), 'package-manager');
  });

  it.effect('writes the Glossary page, a section per term, a name in bold as plain words', () => {
    return Effect.gen(function* () {
      const terms = yield* Effect.fromResult(requirePublishedTerms(GLOSSARY));

      const page = yield* glossaryPage(terms);

      assert.strictEqual(page.file, '(guides)/glossary.mdx');
      assert.include(page.text, 'title: "Glossary"');
      assert.isTrue(pipe(page.text, String.endsWith('\n\n## Check\n\nWhat runs \\{once\\}.\n\n## Policy\n\nOne guardrail, whose answer is a Decision about `{files}`.\n')));
    });
  });

  it('publishes nothing of a glossary without terms', () => {
    assert.deepStrictEqual(requirePublishedTerms('# Atlas\n'), Result.succeed([]));
  });
});
