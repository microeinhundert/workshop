import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Path, pipe, Result, String } from 'effect';

import { GLOSSARY_SOURCE, repositoryGlossary } from '#src/shared/lib/generated-pages.ts';
import { GLOSSARY_TERMS } from '#src/shared/model/glossary-links.ts';
import { glossaryTerms } from '#src/shared/model/glossary.ts';

/**
 * The line a term's entry starts with: its name in bold, then a colon.
 */
const TERM_LINE = /^\*\*(.+)\*\*:$/gmu;

/**
 * Every project's glossary, relative to the repository's root.
 */
const OTHER_GLOSSARIES = 'projects/*/GLOSSARY.md';

layer(NodeServices.layer)("harness-kit's glossary", (it) => {
  it.effect('has the terms the pages link to the Glossary page, and no other harness-kit term', () => {
    return Effect.gen(function* () {
      const glossary = yield* repositoryGlossary;

      const terms = Array.map(glossaryTerms(glossary), (entry) => {
        return entry.term;
      });

      assert.sameMembers([...terms], GLOSSARY_TERMS);
    });
  });

  it.effect("defines each term without a term of another project's glossary, which the Glossary page's readers do not know", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const glossary = yield* repositoryGlossary;
      const root = yield* workspaceRoot(import.meta.dirname);

      const others = yield* fileSystem.glob(OTHER_GLOSSARIES, {
        exclude: [GLOSSARY_SOURCE],
        root,
      });

      const texts = yield* Effect.forEach(
        others,
        (file) => {
          return fileSystem.readFileString(path.join(root, file));
        },
        {
          concurrency: 1,
        },
      );

      const otherTerms = Array.flatMap(texts, (text) => {
        return pipe(
          text,
          String.matchAll(TERM_LINE),
          Array.fromIterable,
          Array.map((match) => {
            return match[1] ?? '';
          }),
        );
      });

      const mentions = Array.flatMap(glossaryTerms(glossary), ({ avoid, definition, term }) => {
        return Array.filterMap(otherTerms, (otherTerm) => {
          if (!pipe(`${definition} ${avoid}`, String.includes(otherTerm))) {
            return Result.failVoid;
          }

          return Result.succeed(`${term}: ${otherTerm}`);
        });
      });

      assert.isNotEmpty(otherTerms);
      assert.deepStrictEqual(mentions, []);
    });
  });
});
