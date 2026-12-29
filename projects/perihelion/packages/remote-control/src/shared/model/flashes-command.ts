// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * How the Stage treats its viewer's eyes (`setFlashes`): whether it softens its flashes, which it keeps for the
 * viewer's next session, and whether the viewer has been warned of them. A field left out stays as it is.
 */
export const FlashesCommand = Schema.Struct({
  areSoftened: Schema.Boolean.annotate({
    description: 'Whether flashes swell to a glow and fade instead of flashing. The Stage keeps the choice from one session to the next. Left out, the choice stays as it is.',
  }).pipe(Schema.optionalKey),
  isWarningGiven: Schema.Boolean.annotate({
    description:
      'Whether the viewer has been warned of the flashes. `true` takes the Stage’s own Flash warning down and lets the Show that waited for it play. `false` holds the Show until the next viewer has been warned, and softens every flash until then. Left out, it stays as it is.',
  }).pipe(Schema.optionalKey),
});

/**
 * How the Stage treats its viewer's eyes.
 */
export type FlashesCommand = typeof FlashesCommand.Type;
