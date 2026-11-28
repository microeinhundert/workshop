import { Option, pipe } from 'effect';

import { identifierName } from './effect-source-scope.ts';

/**
 * A node that may carry a name: an identifier, or any other node of the syntax tree.
 */
interface MaybeNamed {
  readonly name?: unknown;
  readonly type: string;
}

/**
 * Whether a node is an identifier with the given name; a missing node is none.
 */
export const isIdentifierNamed = (node: MaybeNamed | null | undefined, name: string): boolean => {
  return pipe(node, Option.fromNullishOr, Option.flatMap(identifierName), Option.contains(name));
};
