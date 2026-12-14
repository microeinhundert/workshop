import { Schema } from 'effect';

import { GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import { type DraftId, DraftIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * A generation mode the user chose on the draft card.
 */
export type ChosenMode = typeof GenerationModeAnswerSchema.Type;

/**
 * The save of a generation mode chosen on the draft card, as the tool that saves a draft's answers reads it: the draft
 * and the mode as the answer of its stage.
 */
export const ModeChoiceSchema = Schema.Struct({
  answers: Schema.Struct({
    generationMode: GenerationModeAnswerSchema,
  }),
  draftId: DraftIdSchema,
});

/**
 * Encodes the save of a chosen mode as the tool reads it.
 */
const encodeChoice = Schema.encodeEffect(ModeChoiceSchema);

/**
 * The save, as the tool reads it, of the mode the user chose for a draft.
 */
export const encodeModeChoice = (draftId: DraftId, mode: ChosenMode) => {
  return encodeChoice({
    answers: {
      generationMode: mode,
    },
    draftId,
  });
};

/**
 * The message the draft card adds to the conversation once it saved the mode the user chose, in the form the plugin's
 * skill reads its `FLUX ui:` callbacks: it asks for the image, and the draft's scene and person travel with it.
 */
export const modeChosenMessage = (draftId: DraftId, mode: ChosenMode) => {
  return `FLUX ui: action=mode_chosen; draft=${draftId}; mode=${mode.id}`;
};
