import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

import { blocksWithoutKnownLanguage, includedFiles, inlineCheckedExamples } from '#src/shared/model/code-examples.ts';
import { everyContentPage, handWrittenPages } from '#tests/helpers/docs-files.ts';

/**
 * The files a page may embed: code from the folders the type check of this package covers (its examples, and the
 * repository's own `harness.config.ts`, which harness-kit's type check covers), and the option tables and "At a glance"
 * cards the build generates from harness-kit's constructors (`content/policy-options/`, `content/policy-glance/`), which
 * hold no code.
 */
const CHECKED_EXAMPLES = ['examples/', 'content/repository/harness.config.ts', 'content/policy-options/', 'content/policy-glance/'];

/**
 * The relative paths of a page's Markdown images.
 */
const imagePaths = (text: string) => {
  return pipe(
    text,
    String.matchAll(/!\[[^\]]*\]\((?<file>\.[^)\s]*)\)/gu),
    Array.fromIterable,
    Array.map((match) => {
      return match.groups?.file ?? '';
    }),
  );
};

layer(NodeServices.layer)('The code examples of the docs', (it) => {
  it.effect('come from files the type check covers, never written inline', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const pages = yield* handWrittenPages;

      const inline = Array.flatMap(pages, (page) => {
        return Array.map(inlineCheckedExamples(page.text), (language) => {
          return `${page.file}: an inline ${language} block`;
        });
      });

      const included = Array.flatMap(pages, (page) => {
        return Array.map(includedFiles(page.text), (file) => {
          return path.relative('.', path.join(path.dirname(page.file), file));
        });
      });

      const unchecked = Array.filter(included, (file) => {
        return !Array.some(CHECKED_EXAMPLES, (checked) => {
          return pipe(file, String.startsWith(checked));
        });
      });

      const missing = yield* Effect.filter(
        included,
        (file) => {
          return Effect.map(fileSystem.exists(file), (exists) => {
            return !exists;
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual([...inline, ...unchecked, ...missing], []);
    });
  });

  it.effect("reach the repository's files and the kit's through the generated link, never a count of ../ out of the package", () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const pages = yield* everyContentPage;

      const outside = Array.flatMap(pages, (page) => {
        const climbing = Array.filter([...includedFiles(page.text), ...imagePaths(page.text)], (file) => {
          return pipe(path.relative('.', path.join(path.dirname(page.file), file)), String.startsWith('..'));
        });

        return Array.map(climbing, (file) => {
          return `${page.file}: ${file} climbs out of the package`;
        });
      });

      assert.deepStrictEqual(outside, []);
    });
  });

  it.effect('name their language on every page, the generated ones included: one the site highlights, or text for plain text', () => {
    return Effect.gen(function* () {
      const pages = yield* everyContentPage;

      const plain = Array.flatMap(pages, (page) => {
        return Array.map(blocksWithoutKnownLanguage(page.text), (language) => {
          return `${page.file}: a code block in ${language}`;
        });
      });

      assert.isAbove(pages.length, 40);
      assert.deepStrictEqual(plain, []);
    });
  });
});
