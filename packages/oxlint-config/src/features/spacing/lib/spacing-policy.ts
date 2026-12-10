import { Array, Match, Option } from 'effect';
import type { ESTree, SourceCode } from 'vite-plus/lint/plugins';

import { isMethod, isMethodOverloadSignature, isSinglelineField, isSpacedMember, isUndocumentedSinglelineField } from './class-members.ts';
import { isModuleStatement, isOverloadOrImplementation, isOverloadSignature, isSinglelineBinding, isUndocumentedSinglelineBinding } from './module-statements.ts';
import { ANY_STATEMENT, BLOCK_LIKE, CONTROL_FLOW, DECLARATION, IMPORT, MULTILINE_BINDING, type StatementKind } from './statement-kinds.ts';

/**
 * Spacing between two adjacent statements: `always` requires a blank line, `any` leaves the choice to the author.
 */
interface SpacingEntry {
  readonly above: StatementKind;
  readonly below: StatementKind;
  readonly blankLine: 'always' | 'any';
}

/**
 * Spacing policy in precedence order: the last entry that matches a statement pair decides, and unmatched pairs are
 * free. Blank lines separate imports from code, module-level statements, declarations, multiline bindings, control flow
 * and blocks; consecutive imports, undocumented single-line bindings and overload groups may stay together. In a class
 * body, methods, static blocks, multiline members and documented members stand apart, while undocumented single-line
 * fields and method overloads may stay together.
 */
const SPACING_POLICY: readonly SpacingEntry[] = [
  {
    above: IMPORT,
    below: ANY_STATEMENT,
    blankLine: 'always',
  },
  {
    above: ANY_STATEMENT,
    below: isModuleStatement,
    blankLine: 'always',
  },
  {
    above: isModuleStatement,
    below: ANY_STATEMENT,
    blankLine: 'always',
  },
  {
    above: ANY_STATEMENT,
    below: DECLARATION,
    blankLine: 'always',
  },
  {
    above: DECLARATION,
    below: ANY_STATEMENT,
    blankLine: 'always',
  },
  {
    above: ANY_STATEMENT,
    below: MULTILINE_BINDING,
    blankLine: 'always',
  },
  {
    above: MULTILINE_BINDING,
    below: ANY_STATEMENT,
    blankLine: 'always',
  },
  {
    above: ANY_STATEMENT,
    below: CONTROL_FLOW,
    blankLine: 'always',
  },
  {
    above: BLOCK_LIKE,
    below: ANY_STATEMENT,
    blankLine: 'always',
  },
  {
    above: ANY_STATEMENT,
    below: isSpacedMember,
    blankLine: 'always',
  },
  {
    above: isSpacedMember,
    below: ANY_STATEMENT,
    blankLine: 'always',
  },
  {
    above: IMPORT,
    below: IMPORT,
    blankLine: 'any',
  },
  {
    above: isSinglelineBinding,
    below: isUndocumentedSinglelineBinding,
    blankLine: 'any',
  },
  {
    above: isOverloadSignature,
    below: isOverloadOrImplementation,
    blankLine: 'any',
  },
  {
    above: isSinglelineField,
    below: isUndocumentedSinglelineField,
    blankLine: 'any',
  },
  {
    above: isMethodOverloadSignature,
    below: isMethod,
    blankLine: 'any',
  },
];

/**
 * Statement inside any labels (`outer: for (…)`), which is what the policy classifies.
 */
const unlabeled = (statement: ESTree.Node): ESTree.Node => {
  return Match.value(statement).pipe(
    Match.discriminator('type')('LabeledStatement', (labeled) => {
      return unlabeled(labeled.body);
    }),
    Match.orElse((unlabeledStatement) => {
      return unlabeledStatement;
    }),
  );
};

/**
 * Whether the policy requires a blank line between two adjacent statements.
 */
export const requiresBlankLine = (
  statements: {
    readonly next: ESTree.Node;
    readonly previous: ESTree.Node;
  },
  sourceCode: SourceCode,
): boolean => {
  const above = unlabeled(statements.previous);
  const below = unlabeled(statements.next);

  const decidingEntry = Array.findLast(SPACING_POLICY, (entry) => {
    return entry.above(above, sourceCode) && entry.below(below, sourceCode);
  });

  return Option.exists(decidingEntry, (entry) => {
    return entry.blankLine === 'always';
  });
};
