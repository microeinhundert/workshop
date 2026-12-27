import { Option, pipe, Predicate } from 'effect';

/**
 * A node that may carry a name: an identifier, or any other node of the syntax tree.
 */
interface MaybeNamed {
  readonly name?: unknown;
  readonly type: string;
}

/**
 * The name of an identifier node, none for any other node.
 */
export const identifierName = (node: MaybeNamed): Option.Option<string> => {
  return Option.filter(Option.liftPredicate(node.name, Predicate.isString), () => {
    return node.type === 'Identifier';
  });
};

/**
 * Whether a node is an identifier with the given name; a missing node is none.
 */
export const isIdentifierNamed = (node: MaybeNamed | null | undefined, name: string): boolean => {
  return pipe(node, Option.fromNullishOr, Option.flatMap(identifierName), Option.contains(name));
};
