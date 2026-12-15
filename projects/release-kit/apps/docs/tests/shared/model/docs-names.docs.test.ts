import { assert, layer } from '@effect/vitest';
import { PRINT_TIMEOUT } from '@microeinhundert/docs/contribution-files';
import { Array, Effect } from 'effect';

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

      assert.isAbove(pages.length, 14);
      assert.deepStrictEqual(problems, []);
    });
  });
});
