import { assert, describe, it } from '@effect/vitest';
import { forgetCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { completedGeneration } from '#tests/helpers/completed-generation.ts';
import { readyGroup } from '#tests/helpers/group-scenarios.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { blocksOf } from '#tests/helpers/tool-content.ts';

describe('Image inspection lifecycle', () => {
  it.effect('inspects each ready group member using its individual address', () => {
    return Effect.gen(function* () {
      const { fixture, ref, state } = yield* readyGroup(2);

      const images = yield* Effect.forEach(
        state.items,
        (item) => {
          return fixture.call('compose_inspect_image', Struct.pick(item, ['draftId', 'requestId']));
        },
        {
          concurrency: 1,
        },
      );

      const group = yield* fixture.call('compose_inspect_image', ref);

      assert.deepStrictEqual(
        Array.map(images, (response) => {
          return blocksOf(response, McpSchema.ImageContent).length;
        }),
        [1, 1],
      );
      assert.isTrue(group.isError);
      const submissions = yield* fixture.submissions;
      assert.lengthOf(submissions, 2);
    });
  });

  it.effect('reuses stored pixels without contacting the provider or submitting work', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completedGeneration;
      yield* fixture.tool('compose_inspect_image', ref);
      forgetCalls(fixture.fetch);

      const response = yield* fixture.call('compose_inspect_image', ref);

      assert.lengthOf(blocksOf(response, McpSchema.ImageContent), 1);
      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('reports an unreadable stored image while preserving its result link', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio({
        result: new Uint8Array([1, 2, 3]),
      });

      const { ref } = yield* fixture.completed;

      const inspection = yield* fixture.call('compose_inspect_image', ref);
      const result = yield* fixture.tool('compose_result', ref);

      assert.isTrue(inspection.isError);
      assert.deepStrictEqual(blocksOf(inspection, McpSchema.ImageContent), []);
      assert.strictEqual(result.status, 'Ready');
    });
  });
});
