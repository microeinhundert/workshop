import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef } from 'effect';

import { chooseMode } from '#src/app/ui/widget-app/widget-app-commands.ts';
import { WidgetAppMessage } from '#src/app/ui/widget-app/widget-app-messages.ts';
import { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';
import { ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { SURPRISE_ME_MODE } from '#tests/helpers/generation-modes.ts';
import { BridgeRequest, recordingBridge, SAVED_RESULT } from '#tests/helpers/recording-bridge.ts';

/**
 * What the widget asks the host when the user chose Surprise me for the draft.
 */
const CHOICE = {
  draftId: ATTACHED_DRAFT_CARD.id,
  mode: SURPRISE_ME_MODE,
};

describe('Choosing a generation mode on the draft card', () => {
  it.effect('saves the mode with the tool that saves a draft answers, shows the model the thumbnails, then asks for the image in the conversation', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.orDie(toolResultOf(ATTACHED_DRAFT_CARD));
        },
      });

      yield* chooseMode(bridge, CHOICE);

      const [first, ...rest] = MutableRef.get(requests);

      assert.deepStrictEqual(
        first,
        BridgeRequest.CallTool({
          call: {
            arguments: {
              answers: {
                generationMode: SURPRISE_ME_MODE,
              },
              draftId: ATTACHED_DRAFT_CARD.id,
            },
            name: 'compose_update',
          },
        }),
      );

      assert.deepStrictEqual(
        Array.map(rest, (request) => {
          return request._tag;
        }),
        ['UploadFile', 'UploadFile', 'ShowImages', 'SendMessage'],
      );
    });
  });

  it.effect('sends the message of the choice with the thumbnails of the scene and the person of the saved draft', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.orDie(toolResultOf(ATTACHED_DRAFT_CARD));
        },
      });

      yield* chooseMode(bridge, CHOICE);

      assert.deepStrictEqual(Array.filter(MutableRef.get(requests), BridgeRequest.$is('SendMessage')), [
        BridgeRequest.SendMessage({
          message: {
            images: ATTACHED_DRAFT_CARD.thumbnails,
            text: `FLUX ui: action=mode_chosen; draft=${ATTACHED_DRAFT_CARD.id}; mode=surprise_me`,
          },
        }),
      ]);
    });
  });

  it.effect('sends the message of the choice without images when the saved result holds no draft card', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge();

      yield* chooseMode(bridge, CHOICE);

      assert.deepStrictEqual(Array.filter(MutableRef.get(requests), BridgeRequest.$is('SendMessage')), [
        BridgeRequest.SendMessage({
          message: {
            images: [],
            text: `FLUX ui: action=mode_chosen; draft=${ATTACHED_DRAFT_CARD.id}; mode=surprise_me`,
          },
        }),
      ]);
    });
  });

  it.effect('answers the saved draft', () => {
    return Effect.gen(function* () {
      const { bridge } = recordingBridge();

      const answer = yield* chooseMode(bridge, CHOICE);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.SucceededChooseMode({
          result: SAVED_RESULT,
        }),
      );
    });
  });

  it.effect('answers the reason the tool refused the mode and says nothing to the conversation', () => {
    return Effect.gen(function* () {
      const { bridge, requests } = recordingBridge({
        callTool: () => {
          return Effect.fail(
            HostRequestFailed.make({
              message: 'The draft is not ready for its mode.',
            }),
          );
        },
      });

      const answer = yield* chooseMode(bridge, CHOICE);

      assert.deepStrictEqual(
        answer,
        WidgetAppMessage.FailedChooseMode({
          message: 'The draft is not ready for its mode.',
        }),
      );

      assert.isFalse(Array.some(MutableRef.get(requests), BridgeRequest.$is('SendMessage')));
    });
  });
});
