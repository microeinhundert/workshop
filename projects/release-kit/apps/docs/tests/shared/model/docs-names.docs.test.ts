import { assert, layer } from '@effect/vitest';
import { guideText, PRINT_TIMEOUT } from '@microeinhundert/docs/testing';
import { Array, Effect, Option, pipe, String } from 'effect';

import { unknownDocsNames } from '#src/shared/model/docs-names.ts';
import { docsPages } from '#tests/helpers/docs-files.ts';
import { PrintedReference } from '#tests/helpers/printed-reference.ts';

layer(PrintedReference.layer, {
  timeout: PRINT_TIMEOUT,
})('The docs as they are written', (it) => {
  it.effect("name only the commands, flags and configuration keys release-kit's code has", () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const pages = yield* docsPages;

      const problems = Array.flatMap(pages, (page) => {
        return Array.map(unknownDocsNames(printedReference, page.text), (problem) => {
          return `${page.file}: ${problem}`;
        });
      });

      assert.isAbove(pages.length, 21);
      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect('give every command, but the parts of a job, a row of the command line guide', () => {
    return Effect.gen(function* () {
      const printedReference = yield* PrintedReference;
      const guide = yield* guideText('(guides)/command-line.mdx');

      const commands = Array.filter(printedReference.commands, ({ path }) => {
        return path.length === 2;
      });

      const missing = Array.filter(commands, ({ path }) => {
        const listed = pipe(
          Array.last(path),
          Option.exists((name) => {
            return pipe(guide, String.includes(`| \`${name}\``));
          }),
        );

        return !listed;
      });

      assert.isNotEmpty(commands);
      assert.deepStrictEqual(missing, []);
    });
  });
});
