import { Array, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * The text a node spells as a string without running code: a string literal (`'promise'`) or a template literal without
 * expressions (`` `promise` ``); none for any other node, for a template literal with an expression and for one whose
 * text holds an invalid escape.
 */
export const staticString = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Literal', (literal) => {
      return Option.liftPredicate(literal.value, Predicate.isString);
    }),
    Match.discriminator('type')('TemplateLiteral', (template) => {
      return Option.flatMap(
        Option.liftPredicate(template, (literal) => {
          return Array.isReadonlyArrayEmpty(literal.expressions);
        }),
        (literal) => {
          return Option.flatMap(Array.head(literal.quasis), (quasi) => {
            return Option.fromNullishOr(quasi.value.cooked);
          });
        },
      );
    }),
    Match.orElse(() => {
      return Option.none();
    }),
  );
};

/**
 * The name a node spells statically: an identifier's name (`promise`), or the text of a string literal or of a template
 * literal without expressions; none for any other node.
 */
export const staticName = (node: ESTree.Node): Option.Option<string> => {
  return Match.value(node).pipe(
    Match.discriminator('type')('Identifier', (identifier) => {
      return Option.some(identifier.name);
    }),
    Match.orElse(staticString),
  );
};

/**
 * A key as a member access or an object property writes it: the key node, and whether it is computed (`owner[key]`,
 * `{ [key]: value }`).
 */
export interface Keyed {
  readonly computed: boolean;
  readonly key: ESTree.Node;
}

/**
 * The name a key spells statically: a plain identifier key, or a string literal or an expression-free template literal
 * key, computed or not (`owner.name`, `owner['name']`, ``owner[`name`]``, `{ 'name': value }`); none for a computed
 * identifier, which reads a variable, and for any other computed expression.
 */
export const staticKeyName = ({ computed, key }: Keyed): Option.Option<string> => {
  return pipe(
    key,
    Option.liftPredicate((written) => {
      return !computed || written.type !== 'Identifier';
    }),
    Option.flatMap(staticName),
  );
};
