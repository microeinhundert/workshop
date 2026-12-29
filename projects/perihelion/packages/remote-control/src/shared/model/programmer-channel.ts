// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

/**
 * A part of the Show the programmer holds values on and releases on its own: the show's state
 * beside the Rig (`setShow`), the Fixtures, the trusses (the Rails and Flown battens), the lasers,
 * the strobes, the pixel lines under the roof and what the LED panels show (`setScreens`).
 */
export const ProgrammerChannel = Schema.Literals(['show', 'fixtures', 'trusses', 'lasers', 'strobes', 'pixel-lines', 'screens']);

/**
 * A part of the Show the programmer holds values on.
 */
export type ProgrammerChannel = typeof ProgrammerChannel.Type;

/**
 * Where a channel's values come from, as a lighting desk tells it: the built-in Score's playback, or the programmer,
 * whose values override playback field by field until they are released.
 */
export const ControlSource = Schema.Literals(['playback', 'programmer']);

/**
 * Where a channel's values come from.
 */
export type ControlSource = typeof ControlSource.Type;

/**
 * Which channels to release (`release`), so playback plays them again from the transport's
 * moment: those listed, every channel where none is listed or the list is empty.
 */
export const ReleaseCommand = Schema.Struct({
  channels: Schema.Array(ProgrammerChannel)
    .annotate({
      description: 'The channels to hand back to Playback. Left out or empty, every channel is released.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * Which channels to release.
 */
export type ReleaseCommand = typeof ReleaseCommand.Type;
