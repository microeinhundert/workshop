import { Array, Option, pipe, type Predicate, String } from 'effect';
import type { Context, ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether a JSDoc block holds `@deprecated`.
 */
const carriesDeprecated = (comment: ESTree.Comment): boolean => {
  if (comment.type !== 'Block') {
    return false;
  }

  return pipe(comment.value, String.startsWith('*')) && pipe(comment.value, String.includes('@deprecated'));
};

/**
 * Whether the comment directly before a node is a JSDoc block that carries `@deprecated`.
 */
export const isDeprecated = (context: Context): Predicate.Predicate<ESTree.Node> => {
  return (node) => {
    return Option.exists(Array.last(context.sourceCode.getCommentsBefore(node)), carriesDeprecated);
  };
};
