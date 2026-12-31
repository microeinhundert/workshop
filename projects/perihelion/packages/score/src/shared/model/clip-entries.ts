import { Schema } from 'effect';

/**
 * The most entries of a Clip.
 */
const MOST_ENTRIES = 32;

/**
 * Some entries, one at least, applied in order. What may set each panel or
 * each head of the Rig by itself takes as many as there are of them.
 */
export const entriesOf = <Entry extends Schema.Json>(entry: Schema.Codec<Entry, unknown>, most = MOST_ENTRIES) => {
  return Schema.Array(entry).check(Schema.isMinLength(1), Schema.isMaxLength(most)).annotate({
    description: 'What it plays, as the command for its group takes it, applied in order: a later entry wins where two name the same, so an exception for a single one comes after its group’s.',
  });
};
