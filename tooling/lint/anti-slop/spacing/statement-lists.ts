import { Array, HashSet, Option } from 'effect';
import type { ESTree, Visitor } from 'vite-plus/lint/plugins';

/**
 * Two statements that follow each other in the same statement list.
 */
export interface AdjacentStatements {
  readonly next: ESTree.Node;
  readonly previous: ESTree.Node;
}

/**
 * Statement list being visited, with the last statement seen in it.
 */
interface StatementList {
  previous: Option.Option<ESTree.Node>;
}

/**
 * Callbacks that maintain the stack of open statement lists during a traversal.
 */
interface ListHandlers {
  readonly enter: () => void;
  readonly exit: () => void;
  readonly finish: () => void;
  readonly visit: (statement: ESTree.Node) => void;
  readonly visitAndEnter: (statement: ESTree.Node) => void;
}

/**
 * Node types whose children form a statement list in which spacing is checked.
 */
const STATEMENT_LIST_TYPES = HashSet.make('BlockStatement', 'Program', 'StaticBlock', 'SwitchCase', 'SwitchStatement', 'TSInterfaceBody', 'TSModuleBlock', 'TSTypeLiteral');

/**
 * Whether a statement sits directly in a statement list rather than in another statement's slot (`if (a) b;`).
 */
const isListed = (statement: ESTree.Node): boolean => {
  return statement.parent !== null && HashSet.has(STATEMENT_LIST_TYPES, statement.parent.type);
};

/**
 * Appends a statement to a list, recording it as the successor of the list's previous statement.
 */
const append = (list: StatementList, statement: ESTree.Node, adjacentStatements: AdjacentStatements[]) => {
  if (Option.isSome(list.previous)) {
    adjacentStatements.push({ next: statement, previous: list.previous.value });
  }

  list.previous = Option.some(statement);
};

/**
 * Listeners that open and close statement lists around block-like nodes and visit every statement in between.
 * Switch cases, overload signatures and method signatures are statements that also open a list of their own.
 */
const listListeners = (handlers: ListHandlers): Visitor => {
  const { enter, exit, finish, visit, visitAndEnter } = handlers;

  return {
    ':statement': visit,
    BlockStatement: enter,
    'BlockStatement:exit': exit,
    Program: enter,
    'Program:exit': finish,
    StaticBlock: enter,
    'StaticBlock:exit': exit,
    SwitchCase: visitAndEnter,
    'SwitchCase:exit': exit,
    SwitchStatement: enter,
    'SwitchStatement:exit': exit,
    TSDeclareFunction: visitAndEnter,
    'TSDeclareFunction:exit': exit,
    TSInterfaceBody: enter,
    'TSInterfaceBody:exit': exit,
    TSMethodSignature: visitAndEnter,
    'TSMethodSignature:exit': exit,
    TSModuleBlock: enter,
    'TSModuleBlock:exit': exit,
    TSTypeLiteral: enter,
    'TSTypeLiteral:exit': exit,
  };
};

/**
 * Visitor that collects every pair of adjacent statements in a program and hands them over when the program ends.
 */
export const collectAdjacentStatements = (onProgramEnd: (adjacentStatements: readonly AdjacentStatements[]) => void): Visitor => {
  const openLists: StatementList[] = [];
  const adjacentStatements: AdjacentStatements[] = [];

  /**
   * Opens the statement list of a block-like node.
   */
  const enter = () => {
    openLists.push({ previous: Option.none() });
  };

  /**
   * Records a listed statement as the successor of the previous statement in the innermost list.
   */
  const visit = (statement: ESTree.Node) => {
    const list = Option.getOrUndefined(Array.last(openLists));

    if (list === undefined || !isListed(statement)) {
      return;
    }

    append(list, statement, adjacentStatements);
  };

  return listListeners({
    enter,
    exit: () => {
      openLists.pop();
    },
    finish: () => {
      onProgramEnd(adjacentStatements);
      openLists.pop();
    },
    visit,
    visitAndEnter: (statement) => {
      visit(statement);
      enter();
    },
  });
};
