import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { harnessKitReference } from '#src/shared/lib/harness-kit-sources.ts';
import { unknownDocsNames } from '#src/shared/model/docs-names.ts';
import { docsPages } from '#tests/helpers/docs-files.ts';

layer(NodeServices.layer)('The docs as they are written', (it) => {
  it.effect("name only the commands, flags, built-in Policies, presets, operations and configuration keys harness-kit's code has", () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;
      const pages = yield* docsPages;

      const problems = Array.flatMap(pages, (page) => {
        return Array.map(unknownDocsNames(reference, page.text), (problem) => {
          return `${page.file}: ${problem}`;
        });
      });

      assert.isAbove(pages.length, 20);
      assert.deepStrictEqual(problems, []);
    });
  });
});
