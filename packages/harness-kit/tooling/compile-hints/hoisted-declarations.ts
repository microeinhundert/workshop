import { LookupTable } from '@studio/effect-kit';
import { Array, Function, HashSet, Match, Option, Predicate, Struct } from 'effect';
import type { Function as FunctionNode, Node, Program } from 'oxc-parser';

import { descendants, type FunctionRange, nodesInField, rangeKey, stringField } from './chunk-syntax.ts';

/**
 * Where a chunk's function declarations that ran go: `hoist` moves each one of its top level before the chunk's first
 * statement, as the same function in parentheses assigned to a `var` of its name; `keep` leaves them where they are,
 * for a chunk of an import cycle, whose other chunks may call one of them before the chunk's first statement runs.
 */
export type DeclarationPlacement = 'hoist' | 'keep';

/**
 * A function declaration of a chunk's top level that is hoisted: its name and where its text starts and ends.
 */
export interface HoistedDeclaration {
  readonly name: string;
  readonly range: FunctionRange;
}

/**
 * The field of each kind of node that holds what it assigns to.
 */
const ASSIGNMENT_TARGETS = LookupTable.make({
  AssignmentExpression: 'left',
  ForInStatement: 'left',
  ForOfStatement: 'left',
  UpdateExpression: 'argument',
});

/**
 * The names of every identifier a node assigns to, in a pattern too.
 */
const assignedNames = (node: Node): readonly string[] => {
  const targets = Option.match(LookupTable.lookup(ASSIGNMENT_TARGETS, node.type), {
    onNone: Function.constant([]),
    onSome: (key) => {
      return nodesInField(node, key);
    },
  });

  const below = Array.flatMap(targets, (target) => {
    return descendants(target);
  });

  return Array.flatMap(below, (target) => {
    if (target.type !== 'Identifier') {
      return [];
    }

    return stringField(target, 'name');
  });
};

/**
 * Whether a node is a function declaration.
 */
const isFunctionDeclaration = (node: Node): node is FunctionNode => {
  return node.type === 'FunctionDeclaration';
};

/**
 * The declaration a statement of the chunk's top level is, when it is a named function declaration that ran.
 */
const executedDeclaration = (statement: Node, executed: HashSet.HashSet<string>): readonly HoistedDeclaration[] => {
  if (!isFunctionDeclaration(statement) || Predicate.isNull(statement.id)) {
    return [];
  }

  const range = Struct.pick(statement, ['end', 'start']);

  if (!HashSet.has(executed, rangeKey(range))) {
    return [];
  }

  return [
    {
      name: statement.id.name,
      range,
    },
  ];
};

/**
 * The function declarations of a chunk's top level that ran (by {@link rangeKey}) and that nothing in the chunk assigns
 * to; a name assigned anywhere in the chunk, even to another variable of that name in an inner scope, keeps its
 * declaration where it is. The value of each never changes, so a `var` assigned before the chunk's first statement
 * holds the same function wherever the chunk calls it.
 */
const unassignedDeclarations = (program: Program, executed: HashSet.HashSet<string>): readonly HoistedDeclaration[] => {
  const assigned = HashSet.fromIterable(Array.flatMap(descendants(program), assignedNames));

  return Array.flatMap(program.body, (statement) => {
    return Array.filter(executedDeclaration(statement, executed), ({ name }) => {
      return !HashSet.has(assigned, name);
    });
  });
};

/**
 * The function declarations of a chunk's top level to hoist: those that ran and that nothing in the chunk assigns to,
 * unless the placement keeps every declaration where it is.
 */
export const hoistedDeclarations = (program: Program, executed: HashSet.HashSet<string>, placement: DeclarationPlacement): readonly HoistedDeclaration[] => {
  return Match.value(placement).pipe(
    Match.when('keep', Function.constant([])),
    Match.when('hoist', () => {
      return unassignedDeclarations(program, executed);
    }),
    Match.exhaustive,
  );
};
