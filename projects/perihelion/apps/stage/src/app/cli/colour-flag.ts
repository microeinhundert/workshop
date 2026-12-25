import { Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { ColourText } from '#src/shared/model/colour-text.ts';

/**
 * An optional flag of a colour, its linear red, green and blue from 0 to 1 apart by commas.
 */
export const colourFlag = (name: string, description: string) => {
  return schemaFlag(Primitive.String, name, ColourText).pipe(Flag.withMetavar('r,g,b'), Flag.optional, Flag.withDescription(`${description}, linear red,green,blue each 0 to 1, such as 1,0.1,0.05`));
};
