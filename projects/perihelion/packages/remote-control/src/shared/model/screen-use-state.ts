// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';
import { ScreenUse } from '#src/shared/model/screens-command.ts';

/**
 * A picture the Programmer holds on the LED panels, as the stage reports it.
 */
export const ScreenUseState = Schema.Struct({
  crossed: Level.annotate({
    description: 'How far it has come in over what its panels showed before: 0 while it waits for its start, 1 once its crossing is over.',
  }),
  use: ScreenUse.annotate({
    description: 'The picture and the panels that show it, as they were asked for. Where its preset was removed, it has the preset’s last layers as its own.',
  }),
});

/**
 * A picture the Programmer holds on the LED panels.
 */
export type ScreenUseState = typeof ScreenUseState.Type;
