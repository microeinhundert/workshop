// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableRef, Option } from 'effect';

import { SharedImagesSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';
import { hostedWindow } from '#tests/helpers/hosted-window.ts';

/**
 * What the widget shows the model.
 */
const SHARED = SharedImagesSchema.make({
  imageIds: [HostFileIdSchema.make('file-1')],
  modelContent: 'The saved reference.',
  privateContent: {
    draftId: 'draft-1',
  },
});

describe('MCP Apps window bridge widget state', () => {
  it.effect('shows the model the images through the widget state of the host', () => {
    return Effect.gen(function* () {
      const host = yield* hostedWindow;
      const states = MutableRef.make<readonly unknown[]>([]);

      const bridge = windowBridge({
        ...host.viewWindow,
        openai: {
          setWidgetState: (state) => {
            MutableRef.update(states, (all) => {
              return [...all, state];
            });

            return Promise.resolve();
          },
        },
      });

      yield* bridge.showImages(SHARED);

      assert.deepStrictEqual(MutableRef.get(states), [SHARED]);
    });
  });

  it.effect('reads what the widget shared from the widget state the host holds', () => {
    return Effect.gen(function* () {
      const host = yield* hostedWindow;

      const bridge = windowBridge({
        ...host.viewWindow,
        openai: {
          widgetState: SHARED,
        },
      });

      const shared = yield* bridge.sharedImages;

      assert.deepStrictEqual(shared, Option.some(SHARED));
    });
  });

  it.effect('shows and reads nothing on a host without the widget-state extension', () => {
    return Effect.gen(function* () {
      const host = yield* hostedWindow;
      const bridge = windowBridge(host.viewWindow);

      yield* bridge.showImages(SHARED);

      const shared = yield* bridge.sharedImages;

      assert.deepStrictEqual(shared, Option.none());
    });
  });
});
