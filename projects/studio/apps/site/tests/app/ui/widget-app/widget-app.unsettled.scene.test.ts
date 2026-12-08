// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect, Exit } from 'effect';

import { ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { receivedToolResult, TOOL_RESULTS, waitingWidgetScene } from '#tests/helpers/widget-scenes.ts';

/**
 * A scene that shows a draft card with thumbnails and leaves the Command that shares them pending.
 */
const sceneLeavingShareUnsettled = Effect.gen(function* () {
  const result = yield* toolResultOf(ATTACHED_DRAFT_CARD);
  const scene = yield* waitingWidgetScene;

  scene.subscription(TOOL_RESULTS, receivedToolResult(result));
});

describe('Widget scene that ends with a command unsettled', () => {
  it.effect('names the pending command and how to settle it', () => {
    return Effect.gen(function* () {
      const exit = yield* sceneLeavingShareUnsettled.pipe(Effect.scoped, Effect.exit);

      assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
      assert.include(String(exit), 'ShareThumbnails(');
      assert.include(String(exit), 'is pending: settle it with resolve or fail');
    });
  });
});
