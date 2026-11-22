import { Schema, Struct } from 'effect';

import { GenerationInputSchema } from '#src/features/drafts/model/generation-input.ts';

/**
 * The input a card shows of what its generation was made from, narrowed to the given input fields.
 */
export const shownInput = <const Keys extends readonly (keyof typeof GenerationInputSchema.fields)[]>(keys: Keys) => {
  return Schema.optionalKey(Schema.Struct(Struct.pick(GenerationInputSchema.fields, keys)));
};
