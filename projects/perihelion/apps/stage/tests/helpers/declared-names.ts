import { Array, Option } from 'effect';

import { outlineOf } from '#src/features/comments/model/source-declarations.ts';
import { sourceOf } from '#src/features/comments/model/source-text.ts';

/**
 * The names a file's text declares, each as `<line> <name>`, or `<line> <type>.<name>` for a member.
 */
export const declaredNames = (file: string, text: string) => {
  return Array.map(outlineOf(sourceOf(file, text)).declarations, ({ first, name, owner }) => {
    return Option.match(owner, {
      onNone: () => {
        return `${first.line} ${name}`;
      },
      onSome: (type) => {
        return `${first.line} ${type.name}.${name}`;
      },
    });
  });
};
