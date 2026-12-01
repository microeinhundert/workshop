import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, Result, String } from 'effect';

import { repositoryGlossary } from '#src/shared/lib/generated-pages.ts';
import { GLOSSARY_TERMS } from '#src/shared/model/glossary-links.ts';
import { glossaryTerms } from '#src/shared/model/glossary.ts';

/**
 * The line a term's entry starts with: its name in bold, then a colon.
 */
const TERM_LINE = /^\*\*(.+)\*\*:$/gmu;

layer(NodeServices.layer)("The repository's glossary", (it) => {
  it.effect('has the terms the pages link to the Glossary page, and no other harness-kit term', () => {
    return Effect.gen(function* () {
      const glossary = yield* repositoryGlossary;

      const terms = Array.map(glossaryTerms(glossary), (entry) => {
        return entry.term;
      });

      assert.sameMembers([...terms], GLOSSARY_TERMS);
    });
  });

  it.effect("defines each harness-kit term without a term of the Studio, which the Glossary page's readers do not know", () => {
    return Effect.gen(function* () {
      const glossary = yield* repositoryGlossary;

      const studioTerms = pipe(
        glossary,
        String.split('## Agent harness'),
        Array.headNonEmpty,
        String.matchAll(TERM_LINE),
        Array.fromIterable,
        Array.map((match) => {
          return match[1] ?? '';
        }),
      );

      const mentions = Array.flatMap(glossaryTerms(glossary), ({ avoid, definition, term }) => {
        return Array.filterMap(studioTerms, (studioTerm) => {
          if (!pipe(`${definition} ${avoid}`, String.includes(studioTerm))) {
            return Result.failVoid;
          }

          return Result.succeed(`${term}: ${studioTerm}`);
        });
      });

      assert.include(studioTerms, 'Claim');
      assert.deepStrictEqual(mentions, []);
    });
  });
});
