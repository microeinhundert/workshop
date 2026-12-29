// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { Level } from '#src/shared/model/desk-measures.ts';

/**
 * A colour by its own channels, in linear RGB, each 0 to 1.
 */
export const LightColour = Schema.Struct({
  blue: Level.annotate({
    description: 'The blue channel, linear.',
  }),
  green: Level.annotate({
    description: 'The green channel, linear.',
  }),
  red: Level.annotate({
    description: 'The red channel, linear.',
  }),
});

/**
 * A colour in linear RGB.
 */
export type LightColour = typeof LightColour.Type;
