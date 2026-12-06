import { Array, Function, HashSet, Match, Option, Predicate } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { isClosingBrace, isNotSemicolon, staysOnOneLine } from './blank-lines.ts';

/**
 * Test whether a statement, unwrapped from its labels, belongs to a kind the spacing policy distinguishes.
 */
export type StatementKind = (statement: ESTree.Node, sourceCode: SourceCode) => boolean;

/**
 * Node types of the functions an immediately invoked function expression can call.
 */
const FUNCTION_TYPES = HashSet.make('ArrowFunctionExpression', 'FunctionDeclaration', 'FunctionExpression');

/**
 * Node types whose closing brace makes the statement that ends with it block-like.
 */
const BLOCK_TYPES = HashSet.make('BlockStatement', 'SwitchStatement');

/**
 * Statements of one of `types` whose first token is `keyword`; `declare type` or `abstract class` do not count.
 */
const keywordStatement = (keyword: string, ...types: readonly string[]): StatementKind => {
  const statementTypes = HashSet.fromIterable(types);

  return (statement, sourceCode) => {
    return HashSet.has(statementTypes, statement.type) && sourceCode.getFirstToken(statement)?.value === keyword;
  };
};

/**
 * Statements of the given kind that span more than one line, as written or once formatted.
 */
const multiline = (kind: StatementKind): StatementKind => {
  return (statement, sourceCode) => {
    return kind(statement, sourceCode) && !staysOnOneLine(statement, sourceCode);
  };
};

/**
 * Statements of any of the given kinds.
 */
const anyOf = (...kinds: readonly StatementKind[]): StatementKind => {
  return (statement, sourceCode) => {
    return Array.some(kinds, (kind) => {
      return kind(statement, sourceCode);
    });
  };
};

/**
 * Every statement.
 */
export const ANY_STATEMENT: StatementKind = Function.constTrue;

/**
 * Last expression of a comma sequence, which is the callee a sequence-wrapped call invokes.
 */
const sequenceTail = (expression: ESTree.Expression): ESTree.Expression => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('SequenceExpression', (sequence) => {
      return Option.match(Array.last(sequence.expressions), {
        onNone: Function.constant(sequence),
        onSome: sequenceTail,
      });
    }),
    Match.orElse((tail) => {
      return tail;
    }),
  );
};

/**
 * Expression with an optional chain unwrapped.
 */
const withoutChain = (expression: ESTree.Expression): ESTree.Expression => {
  return Match.value(expression).pipe(
    Match.discriminator('type')('ChainExpression', (chain) => {
      return chain.expression;
    }),
    Match.orElse((unchained) => {
      return unchained;
    }),
  );
};

/**
 * Expression a statement evaluates, looking through optional chains and one unary operator (`!function () {}()`).
 */
const evaluatedExpression = (statement: ESTree.ExpressionStatement): ESTree.Expression => {
  return Match.value(withoutChain(statement.expression)).pipe(
    Match.discriminator('type')('UnaryExpression', (unary) => {
      return withoutChain(unary.argument);
    }),
    Match.orElse((expression) => {
      return expression;
    }),
  );
};

/**
 * Whether a statement calls a function expression immediately, which reads like a block.
 */
const isImmediatelyInvokedFunction = (statement: ESTree.Node): boolean => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('ExpressionStatement', (expressionStatement) => {
      const expression = evaluatedExpression(expressionStatement);

      return expression.type === 'CallExpression' && HashSet.has(FUNCTION_TYPES, sequenceTail(expression.callee).type);
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Whether a statement's last token, ignoring a final semicolon, closes a block or a switch body.
 */
const endsWithBlock = (statement: ESTree.Node, sourceCode: SourceCode): boolean => {
  const lastToken = sourceCode.getLastToken(statement, isNotSemicolon);

  if (Predicate.isNull(lastToken) || !isClosingBrace(lastToken)) {
    return false;
  }

  const owner = sourceCode.getNodeByRangeIndex(lastToken.range[0]);

  return Predicate.isNotNull(owner) && HashSet.has(BLOCK_TYPES, owner.type);
};

/**
 * Statements that end with a block: compound statements, `do { } while (…)` and immediately invoked functions.
 */
export const BLOCK_LIKE: StatementKind = (statement, sourceCode) => {
  if (statement.type === 'DoWhileStatement' && statement.body.type === 'BlockStatement') {
    return true;
  }

  return isImmediatelyInvokedFunction(statement) || endsWithBlock(statement, sourceCode);
};

/**
 * Import declarations.
 */
export const IMPORT = keywordStatement('import', 'ImportDeclaration');

/**
 * Declarations of functions, classes, interfaces and type aliases.
 */
export const DECLARATION = anyOf(
  (statement) => {
    return statement.type === 'FunctionDeclaration';
  },
  keywordStatement('class', 'ClassDeclaration'),
  keywordStatement('interface', 'TSInterfaceDeclaration'),
  keywordStatement('type', 'TSTypeAliasDeclaration'),
);

/**
 * `const`, `let`, `var`, `using` and `await using` declarations that span more than one line.
 */
export const MULTILINE_BINDING = anyOf(
  multiline(keywordStatement('const', 'VariableDeclaration')),
  multiline(keywordStatement('let', 'VariableDeclaration')),
  multiline(keywordStatement('var', 'VariableDeclaration')),
  multiline((statement) => {
    return statement.type === 'VariableDeclaration' && Array.contains(['await using', 'using'], statement.kind);
  }),
);

/**
 * Statements that change control flow: `return`, `if`, `switch`, `try` and loops.
 */
export const CONTROL_FLOW = anyOf(
  keywordStatement('return', 'ReturnStatement'),
  keywordStatement('if', 'IfStatement'),
  keywordStatement('switch', 'SwitchStatement'),
  keywordStatement('try', 'TryStatement'),
  keywordStatement('for', 'ForStatement', 'ForInStatement', 'ForOfStatement'),
  keywordStatement('while', 'WhileStatement', 'DoWhileStatement'),
  keywordStatement('do', 'DoWhileStatement'),
);
