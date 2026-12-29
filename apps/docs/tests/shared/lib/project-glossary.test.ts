import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path } from 'effect';

import { projectTerms, writeGlossaryPage } from '#src/shared/lib/project-glossary.ts';

/**
 * A repository whose project `atlas` has a docs app with one page: its root and the app's content folder.
 */
const atlas = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'projects/atlas/apps/docs/content/docs/(guides)/index.mdx': '# Atlas',
  });

  return {
    contentFolder: path.join(root, 'projects/atlas/apps/docs/content/docs'),
    root,
  };
});

layer(NodeServices.layer)("A project's glossary", (it) => {
  it.effect('is written as a page, and the page goes when the project has no published term left', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { contentFolder, root } = yield* atlas();
      const page = path.join(contentFolder, '(guides)', 'glossary.mdx');

      yield* writeFiles(root, {
        'projects/atlas/GLOSSARY.md': '## Language\n\n**Policy**:\nOne guardrail.\n',
      });
      yield* writeGlossaryPage(contentFolder);

      const text = yield* fileSystem.readFileString(page);

      assert.include(text, '## Policy\n\nOne guardrail.');

      yield* fileSystem.remove(path.join(root, 'projects/atlas/GLOSSARY.md'));
      yield* writeGlossaryPage(contentFolder);

      const left = yield* fileSystem.exists(page);

      assert.isFalse(left);
    });
  });

  it.effect('gives the terms a page links by the content folder the page lies in, and none without a glossary', () => {
    return Effect.gen(function* () {
      const { contentFolder, root } = yield* atlas();

      const without = yield* projectTerms(contentFolder);

      yield* writeFiles(root, {
        'projects/atlas/GLOSSARY.md': '## Language\n\n**Policy**:\nOne guardrail.\n\n**Baker**:\nWhat builds it.\n_In the docs_: left out\n',
      });

      const terms = yield* projectTerms(contentFolder);

      assert.deepStrictEqual(without, []);
      assert.deepStrictEqual(
        Array.map(terms, (term) => {
          return term.name;
        }),
        ['Policy'],
      );
    });
  });
});
