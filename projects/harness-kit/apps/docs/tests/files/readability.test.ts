import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { isDeepDive, readabilityProblems } from '@microeinhundert/docs/shared/model/readability.ts';
import { Array, Effect } from 'effect';

import { harnessKitDocs } from '#src/shared/lib/generated-pages.ts';
import { handWrittenPages } from '#tests/helpers/docs-files.ts';

layer(NodeServices.layer)('The shape of the docs', (it) => {
  it.effect('a page on the main path reads quickly: short paragraphs, broken up by code, lists, tables and components', () => {
    return Effect.gen(function* () {
      const pages = yield* handWrittenPages;

      const problems = Array.flatMap(pages, (page) => {
        return Array.map(readabilityProblems(page.text, isDeepDive(page.text)), (problem) => {
          return `${page.file}: ${problem}`;
        });
      });

      assert.deepStrictEqual(problems, []);
    });
  });

  it.effect("a deep dive of the kit's own docs opens with a summary and keeps one idea per paragraph", () => {
    return Effect.gen(function* () {
      const { docs } = yield* harnessKitDocs;

      const problems = Array.flatMap(docs, (doc) => {
        return Array.map(readabilityProblems(doc.text, true), (problem) => {
          return `projects/harness-kit/packages/harness-kit/docs/${doc.name}: ${problem}`;
        });
      });

      assert.isNotEmpty(docs);
      assert.deepStrictEqual(problems, []);
    });
  });
});
