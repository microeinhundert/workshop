import { assert, describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, MutableRef, Option } from 'effect';

import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { readSharedImages, showImagesOnHost, type WidgetStateHostWindow } from '#src/shared/client/mcp-apps/mcp-apps-host-widget-state.ts';
import { SharedImagesSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { HostFileIdSchema } from '#src/shared/model/host-file-id.ts';

/**
 * What the widget shows the model.
 */
const SHARED = SharedImagesSchema.make({
  imageIds: [HostFileIdSchema.make('file-1'), HostFileIdSchema.make('file-2')],
  modelContent: 'The saved references, scene then person.',
  privateContent: {
    draftId: 'draft-1',
  },
});

describe('Host widget state', () => {
  it.effect('sets the text, the image IDs and the private record as the widget state of the host', () => {
    return Effect.gen(function* () {
      const states = MutableRef.make<readonly unknown[]>([]);

      yield* showImagesOnHost({
        openai: {
          setWidgetState: (state) => {
            MutableRef.update(states, (all) => {
              return [...all, state];
            });

            return Promise.resolve();
          },
        },
      })(SHARED);

      assert.deepStrictEqual(MutableRef.get(states), [SHARED]);
    });
  });

  it.effect('does nothing on a host that offers no widget state', () => {
    return Effect.gen(function* () {
      yield* showImagesOnHost({})(SHARED);
      yield* showImagesOnHost({
        openai: {},
      })(SHARED);
    });
  });

  it.effect('fails with the reason when the host refuses the widget state', () => {
    return Effect.gen(function* () {
      const refusal = new Error('refused');

      const failure = yield* Effect.flip(
        showImagesOnHost({
          openai: {
            setWidgetState: () => {
              return Promise.reject(refusal);
            },
          },
        })(SHARED),
      );

      deepStrictEqual(
        failure,
        HostRequestFailed.make({
          cause: refusal,
          message: 'The host did not take the images the widget shows the model.',
        }),
      );
    });
  });

  it.each<{
    readonly state: unknown;
    readonly window: WidgetStateHostWindow;
  }>([
    {
      state: Option.some(SHARED),
      window: {
        openai: {
          widgetState: SHARED,
        },
      },
    },
    {
      state: Option.none(),
      window: {},
    },
    {
      state: Option.none(),
      window: {
        openai: {
          widgetState: null,
        },
      },
    },
    {
      state: Option.none(),
      window: {
        openai: {
          widgetState: {
            modelContent: 'a state of another shape',
          },
        },
      },
    },
  ])('reads the widget state the host holds as $state', ({ state, window }) => {
    assert.deepStrictEqual(readSharedImages(window), state);
  });
});
