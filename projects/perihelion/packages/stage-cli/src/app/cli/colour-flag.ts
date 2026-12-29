// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { StageColourText } from '#src/features/remote/model/stage-colour-text.ts';

/**
 * An optional flag of a colour: its linear red, green and blue from
 * 0 to 1 apart by commas, or the name of the preset it follows.
 */
export const colourFlag = (name: string, description: string) => {
  return schemaFlag(Primitive.String, name, StageColourText).pipe(
    Flag.withMetavar('r,g,b or preset'),
    Flag.optional,
    Flag.withDescription(`${description}, linear red,green,blue each 0 to 1, such as 1,0.1,0.05, or the name of the preset it follows, such as Accent`),
  );
};
