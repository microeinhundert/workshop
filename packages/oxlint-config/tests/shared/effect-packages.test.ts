import { assert, describe, it } from '@effect/vitest';
import { Array, HashMap, HashSet } from 'effect';

import { DUAL_THRESHOLDS, FIRST_ARGUMENTS, UNARY_STEPS } from '#src/shared/effect-helpers.ts';

describe('the helpers of the other Effect packages', () => {
  it('lists the dual helpers of the other Effect packages the workspace imports, and what the reviewed list holds', () => {
    assert.isTrue(
      Array.every(['@effect/ui/Command.map', '@effect/ui/Command.as', '@effect/ui/Command.match', '@effect/ui/Command.afterRefetch', '@effect/ui/UiStruct.evolve', '@effect/ui/Mount.map', '@effect/ai-anthropic/AnthropicConfig.withClientTransform'], (name) => {
        return HashMap.has(DUAL_THRESHOLDS, name);
      }),
    );
    assert.isTrue(HashSet.has(FIRST_ARGUMENTS, '@effect/platform-node/NodeRuntime.runMain'));
    assert.isFalse(HashSet.has(UNARY_STEPS, '@effect/platform-node/NodeRuntime.runMain'));
    assert.isTrue(
      Array.every(['Effect.catchTags', 'Layer.withSpan'], (name) => {
        return HashSet.has(FIRST_ARGUMENTS, name);
      }),
    );
    assert.isFalse(
      Array.some(['http.HttpClientRequest.bodyText', 'Effect.flatMap', 'Effect.findFirst', 'Effect.partition'], (name) => {
        return HashSet.has(FIRST_ARGUMENTS, name);
      }),
    );
  });
});
