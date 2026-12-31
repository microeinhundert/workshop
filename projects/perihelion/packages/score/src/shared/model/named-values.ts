import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Record, type Schema } from 'effect';

import type { DocumentPath } from '#src/shared/model/refusal.ts';

/**
 * A field of a document found by its name, and where it stands.
 */
interface NamedValue {
  readonly path: DocumentPath;
  readonly value: Schema.Json;
}

/**
 * Every field of a name that a value holds, however deep, with its path from the value on. The entries of a
 * Clip hold colours and drawings at many depths (a step of a phaser, a layer's mask, an override), and a walk by
 * the field's name finds them all, those of a channel the client gains later too.
 */
export const valuesNamed = (value: Schema.Json, name: string, path: DocumentPath = []): readonly NamedValue[] => {
  if (isJsonArray(value)) {
    return Array.flatMap(value, (element, index) => {
      return valuesNamed(element, name, [...path, index]);
    });
  }

  if (!isJsonObject(value)) {
    return [];
  }

  return Array.flatMap(Record.toEntries(value), ([key, held]) => {
    const at = [...path, key];
    const below = valuesNamed(held, name, at);

    if (key !== name) {
      return below;
    }

    return [
      {
        path: at,
        value: held,
      },
      ...below,
    ];
  });
};
