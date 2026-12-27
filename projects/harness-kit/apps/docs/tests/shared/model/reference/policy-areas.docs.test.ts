import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, pipe, Result, String } from 'effect';

import { harnessKitReference } from '#src/shared/lib/harness-kit-sources.ts';
import { policyReferenceUrl } from '#src/shared/model/reference/policies-page.ts';
import { POLICY_AREAS, unknownPolicies, unplacedPolicies } from '#src/shared/model/reference/policy-areas.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';

layer(NodeServices.layer)('The areas of the built-in Policies', (it) => {
  it.effect('hold every built-in Policy of the kit, and nothing else', () => {
    return Effect.gen(function* () {
      const reference = yield* harnessKitReference;

      assert.deepStrictEqual(unplacedPolicies(reference), []);
      assert.deepStrictEqual(unknownPolicies(reference), []);
    });
  });

  it.effect('each have a guide that links every one of their Policies to its page in the API reference', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const unlinked = yield* Effect.forEach(
        POLICY_AREAS,
        Effect.fnUntraced(function* (area) {
          const text = yield* fileSystem.readFileString(`${GUIDES_FOLDER}/${area.guide}.mdx`);

          return Array.filterMap(area.policies, (name) => {
            const link = `](/docs/${policyReferenceUrl(name)})`;

            if (pipe(text, String.includes(link))) {
              return Result.failVoid;
            }

            return Result.succeed(`${area.guide}: ${name}`);
          });
        }),
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(Array.flatten(unlinked), []);
    });
  });
});
