import { Array, HashSet, MutableRef, Option } from 'effect';
import type { ESTree, Visitor } from 'vite-plus/lint/plugins';

/**
 * Two statements that follow each other in the same statement list.
 */
interface AdjacentStatements {
  readonly next: ESTree.Node;
  readonly previous: ESTree.Node;
}

/**
 * Statement list being visited, with the last statement seen in it.
 */
interface StatementList {
  readonly previous: Option.Option<ESTree.Node>;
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
 * Open statement lists, innermost last, each with the last statement seen in it.
 */
type OpenLists = MutableRef.MutableRef<readonly StatementList[]>;

/**
 * Pairs of adjacent statements collected so far.
 */
type CollectedPairs = MutableRef.MutableRef<readonly AdjacentStatements[]>;

/**
 * Records a statement as the successor of the previous statement in the innermost open list, which it then becomes.
 */
const recordStatement = (openLists: OpenLists, pairs: CollectedPairs, statement: ESTree.Node) => {
  const lists = MutableRef.get(openLists);

  if (!Array.isReadonlyArrayNonEmpty(lists) || !isListed(statement)) {
    return;
  }

  const { previous } = Array.lastNonEmpty(lists);

  if (Option.isSome(previous)) {
    MutableRef.update(
      pairs,
      Array.append({
        next: statement,
        previous: previous.value,
      }),
    );
  }

  MutableRef.set(
    openLists,
    Array.append(Array.initNonEmpty(lists), {
      previous: Option.some(statement),
    }),
  );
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
 * Opens a new, empty statement list as the innermost one.
 */
const openList = (openLists: OpenLists) => {
  MutableRef.update(
    openLists,
    Array.append<StatementList>({
      previous: Option.none(),
    }),
  );
};

/**
 * Closes the innermost open statement list.
 */
const closeList = (openLists: OpenLists) => {
  MutableRef.update(openLists, Array.dropRight(1));
};

/**
 * Visitor that collects every pair of adjacent statements in a program and hands them over when the program ends.
 */
export const collectAdjacentStatements = (onProgramEnd: (adjacentStatements: readonly AdjacentStatements[]) => void): Visitor => {
  const openLists: OpenLists = MutableRef.make<readonly StatementList[]>([]);
  const pairs: CollectedPairs = MutableRef.make<readonly AdjacentStatements[]>([]);

  /**
   * Opens the statement list of a block-like node.
   */
  const enter = () => {
    openList(openLists);
  };

  /**
   * Closes the innermost statement list.
   */
  const exit = () => {
    closeList(openLists);
  };

  /**
   * Records a listed statement in the innermost list.
   */
  const visit = (statement: ESTree.Node) => {
    recordStatement(openLists, pairs, statement);
  };

  return listListeners({
    enter,
    exit,
    finish: () => {
      onProgramEnd(MutableRef.get(pairs));
      exit();
    },
    visit,
    visitAndEnter: (statement) => {
      visit(statement);
      enter();
    },
  });
};
