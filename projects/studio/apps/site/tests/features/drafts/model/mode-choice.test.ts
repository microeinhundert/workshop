import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { encodeModeChoice, modeChosenMessage } from '#src/features/drafts/model/mode-choice.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { SURPRISE_ME_MODE, WALK_THROUGH_MODE } from '#tests/helpers/generation-modes.ts';

/**
 * The draft a mode is chosen for.
 */
const DRAFT_ID = DraftIdSchema.make('draft-7');

describe('Mode choice', () => {
  it.effect('is saved as the generation mode answer of the draft', () => {
    return Effect.gen(function* () {
      const request = yield* encodeModeChoice(DRAFT_ID, SURPRISE_ME_MODE);

      assert.deepStrictEqual(request, {
        answers: {
          generationMode: SURPRISE_ME_MODE,
        },
        draftId: DRAFT_ID,
      });
    });
  });

  it.each([
    {
      message: 'FLUX ui: action=mode_chosen; draft=draft-7; mode=surprise_me',
      mode: SURPRISE_ME_MODE,
    },
    {
      message: 'FLUX ui: action=mode_chosen; draft=draft-7; mode=walk_through',
      mode: WALK_THROUGH_MODE,
    },
  ])('tells the conversation $mode.label was chosen', ({ message, mode }) => {
    assert.strictEqual(modeChosenMessage(DRAFT_ID, mode), message);
  });
});
