import { Array, Function, Option, Predicate, Record } from 'effect';
import type { ESTree } from 'vite-plus/lint/plugins';

/**
 * Names of the fields that hold child nodes, per node type, as Oxlint's source code exposes them.
 */
export type VisitorKeys = {
  readonly [Key in string]: readonly string[];
};

/**
 * Whether a field value is an AST node.
 */
const isNode = (value: unknown): value is ESTree.Node => {
  return Predicate.hasProperty(value, 'type') && Predicate.isString(value.type);
};

/**
 * Nodes held by one field of a node: the node itself, or the nodes among the elements of a list.
 */
const nodesInField = (node: ESTree.Node, key: string): readonly ESTree.Node[] => {
  if (!Predicate.hasProperty(node, key)) {
    return [];
  }

  const field = node[key];

  if (isNode(field)) {
    return [field];
  }

  if (!Array.isArray(field)) {
    return [];
  }

  return Array.filter(field, isNode);
};

/**
 * Direct children of a node in source order, read through the visitor keys of its type.
 */
export const childNodes = (node: ESTree.Node, visitorKeys: VisitorKeys): readonly ESTree.Node[] => {
  const keys = Option.getOrElse(Record.get(visitorKeys, node.type), Function.constant([]));

  return Array.flatMap(keys, (key) => {
    return nodesInField(node, key);
  });
};

/**
 * Whether a node, or any node below it, nested functions included, is what a predicate accepts.
 */
export const holdsNode = (node: ESTree.Node, visitorKeys: VisitorKeys, accepts: Predicate.Predicate<ESTree.Node>): boolean => {
  return (
    accepts(node) ||
    Array.some(childNodes(node, visitorKeys), (child) => {
      return holdsNode(child, visitorKeys, accepts);
    })
  );
};
