import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, pipe, String } from 'effect';

import { harnessKitReference } from '#src/shared/lib/generated-pages.ts';
import { POLICY_AREAS, unplacedPolicies } from '#src/shared/model/reference/policy-glance.ts';
import { CONTENT_FOLDER } from '#tests/helpers/docs-files.ts';

/**
 * Whether a page opens with its "At a glance" card: it embeds the card before any section of its own.
 */
const opensWithGlance = (text: string, page: string) => {
  const include = `<include>../../policy-glance/${page}.mdx</include>`;

  return pipe(text, String.split('\n## '), Array.headNonEmpty, String.includes(include));
};

layer(NodeServices.layer)('The "At a glance" cards of the Built-in Policies', (it) => {
  it.effect('cover every built-in Policy of the kit but the external one', () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;

      assert.deepStrictEqual(unplacedPolicies(reference), []);
    });
  });

  it.effect('open every page of Built-in Policies they cover, before its first section', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const missing = yield* Effect.filter(
        POLICY_AREAS,
        Effect.fnUntraced(function* (area) {
          const text = yield* fileSystem.readFileString(`${CONTENT_FOLDER}/policies/${area.page}.mdx`);

          return !opensWithGlance(text, area.page);
        }),
      );

      assert.deepStrictEqual(
        Array.map(missing, (area) => {
          return area.page;
        }),
        [],
      );
    });
  });
});
