import { Array, Function, Match, Option } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

import { staticKeyName } from './static-name.ts';

/**
 * Whether a node is the literal `'both'`.
 */
const isBoth = (node: ESTree.Node): boolean => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', ({ value }) => {
      return value === 'both';
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether an object member keeps reading both streams to their ends: a property with a key the tree shows that is no
 * `haltStrategy`, or one that is `'both'`.
 */
const keepsReadingBoth = (member: ESTree.ObjectExpression['properties'][number]): boolean => {
  return Match.value(member).pipe(
    Match.discriminator('type')('Property', (property) => {
      return Option.match(staticKeyName(property), {
        onNone: Function.constFalse,
        onSome: (key) => {
          return key !== 'haltStrategy' || isBoth(property.value);
        },
      });
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether the options of a merge keep reading both streams to their ends: no `haltStrategy`, or `'both'`. `'left'`,
 * `'right'` and `'either'` stop reading one stream when the other ends, which leaves its pipe to fill. Options the tree
 * does not show (a variable, a spread, a computed key, a `haltStrategy` that is no literal) are not shown to keep
 * reading, so they do not count.
 */
export const readsToBothEnds = (options: Option.Option<ESTree.Argument>): boolean => {
  return Option.match(options, {
    onNone: Function.constTrue,
    onSome: (argument) => {
      return Match.value(argument).pipe(
        Match.discriminator('type')('ObjectExpression', ({ properties }) => {
          return Array.every(properties, keepsReadingBoth);
        }),
        Match.orElse(Function.constFalse),
      );
    },
  });
};
