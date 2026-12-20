import { Flag } from 'effect/cli';

import { ColourText } from '#src/shared/model/colour-text.ts';

/**
 * An optional flag of a colour, its linear red, green and blue from 0 to 1 apart by commas.
 */
export const colourFlag = (name: string, description: string) => {
  return Flag.String(name).pipe(Flag.withSchema(ColourText), Flag.withMetavar('r,g,b'), Flag.optional, Flag.withDescription(`${description}, linear red,green,blue each 0 to 1, such as 1,0.1,0.05`));
};
