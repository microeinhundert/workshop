import { Array, Function, Option, Predicate, Record } from 'effect';
import { type Node, visitorKeys } from 'oxc-parser';

/**
 * Where a function's text starts and ends in its file, as Node's coverage and the syntax tree count: UTF-16 code units
 * from the file's start.
 */
export interface FunctionRange {
  readonly end: number;
  readonly start: number;
}

/**
 * The key of a range, by which a set finds it.
 */
export const rangeKey = (range: FunctionRange) => {
  return `${range.start}:${range.end}`;
};

/**
 * Whether a value is a node of the syntax tree.
 */
const isNode = (value: unknown): value is Node => {
  return Predicate.hasProperty(value, 'type') && Predicate.isString(value.type);
};

/**
 * The nodes one field of a node holds: the node itself, or the nodes among the elements of a list.
 */
export const nodesInField = (node: Node, key: string): readonly Node[] => {
  if (!Predicate.hasProperty(node, key)) {
    return [];
  }

  return Array.filter(Array.ensure(node[key]), isNode);
};

/**
 * The nodes right below a node, in source order, read through the visitor keys of its type.
 */
export const childNodes = (node: Node): readonly Node[] => {
  const keys = Option.getOrElse(Record.get(visitorKeys, node.type), Function.constant([]));

  return Array.flatMap(keys, (key) => {
    return nodesInField(node, key);
  });
};

/**
 * The node and every node below it, in source order.
 */
export const descendants = (node: Node): readonly Node[] => {
  return [
    node,
    ...Array.flatMap(childNodes(node), (child) => {
      return descendants(child);
    }),
  ];
};

/**
 * The text of a string literal, or of an identifier, the field of the given name holds as a string.
 */
export const stringField = (node: Node, key: 'name' | 'value'): readonly string[] => {
  if (!Predicate.hasProperty(node, key)) {
    return [];
  }

  const text = node[key];

  if (!Predicate.isString(text)) {
    return [];
  }

  return [text];
};
