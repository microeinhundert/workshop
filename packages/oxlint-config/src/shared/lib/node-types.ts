import { Array, Equivalence, Match, Option, pipe, Predicate } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Whether an optional node is the given node itself, by identity. `Option.contains` uses `Equal.equals`, which walks
 * the nodes deeply through their parent and child links and caches its results on objects that a later mutation of the
 * tree can leave stale, where identity is one comparison. The equivalence is built once here, where
 * `Option.containsWith(…)(a, b)` at each call site would build it on every call.
 */
export const containsNode = Option.containsWith(Equivalence.strictEqual<ESTree.Node>());

/**
 * Whether a list holds the given node itself, by identity, for the same reasons as `containsNode`.
 */
export const listContainsNode = Array.containsWith(Equivalence.strictEqual<ESTree.Node>());

/**
 * The syntax-tree node of a type.
 */
type NodeOfType<Type extends ESTree.Node['type']> = ESTree.Node extends infer Candidate
  ? Candidate extends {
      readonly type: infer Tag;
    }
    ? Type extends Tag
      ? Candidate
      : never
    : never
  : never;

/**
 * An identifier of any kind, one that reads a binding or one that declares it.
 */
export type IdentifierNode = NodeOfType<'Identifier'>;

/**
 * A literal: a boolean, `null`, a number, a string, a bigint or a regular expression. `vite-plus/lint/plugins` exports
 * no `ESTree.Literal`, so rule code names it through this alias, derived from the node union.
 */
export type LiteralNode = NodeOfType<'Literal'>;

/**
 * A property of an object literal or an object pattern. `vite-plus/lint/plugins` exports no `ESTree.Property`, so rule
 * code names it through this alias, derived from the node union.
 */
export type PropertyNode = NodeOfType<'Property'>;

/**
 * The refinement that holds for a syntax-tree node of the given type and narrows it to that node.
 */
export const isNodeOfType = <const Type extends ESTree.Node['type']>(type: Type): Predicate.Refinement<ESTree.Node, NodeOfType<Type>> => {
  return (node): node is NodeOfType<Type> => {
    return node.type === type;
  };
};

/**
 * The parent of a node when it is a node of the given type.
 */
export const parentOfType = <const Type extends ESTree.Node['type']>(node: ESTree.Node, type: Type): Option.Option<NodeOfType<Type>> => {
  return pipe(Option.fromNullishOr(node.parent), Option.filter(isNodeOfType(type)));
};

/**
 * Whether a node is a function that runs code: an arrow function, a function declaration or a function expression.
 */
export const isRuntimeFunction = pipe(isNodeOfType('ArrowFunctionExpression'), Predicate.or(isNodeOfType('FunctionDeclaration')), Predicate.or(isNodeOfType('FunctionExpression')));

/**
 * Expression an arrow function returns directly, or none for a block body.
 */
export const expressionBody = (arrow: ESTree.ArrowFunctionExpression): Option.Option<ESTree.Expression> => {
  return Match.value(arrow.body).pipe(Match.discriminator('type')('BlockStatement', Option.none<ESTree.Expression>), Match.orElse(Option.some<ESTree.Expression>));
};
