import { Array, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName } from './static-name.ts';

/**
 * The value an object literal gives a key, written as a plain or a string key; none when it has no such property.
 */
export const propertyValue = (object: ESTree.ObjectExpression, name: string): Option.Option<ESTree.Expression> => {
  return Array.findFirst(object.properties, (property) => {
    if (property.type !== 'Property' || !Option.contains(staticKeyName(property), name)) {
      return Option.none();
    }

    return Option.some(property.value);
  });
};
