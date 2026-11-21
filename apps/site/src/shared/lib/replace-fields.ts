import { Optic, Schema } from 'effect';

/**
 * A copy of a schema-backed value with some fields replaced. The schema's iso optic rebuilds the value, so
 * the copy is validated like a fresh construction and keeps its class.
 */
export const replaceFields = <
  Codec extends Schema.Constraint & {
    readonly Iso: object;
  },
>(
  schema: Codec,
  value: Codec['Type'],
  changes: Partial<Codec['Iso']>,
): Codec['Type'] => {
  return Optic.modify(value, Schema.toIso(schema), (fields) => {
    return {
      ...fields,
      ...changes,
    };
  });
};
