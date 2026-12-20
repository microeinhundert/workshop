import { Array, pipe, String } from 'effect';

import type { LintFinding } from '#src/shared/model/lint-finding.ts';

/**
 * The checks whose fixes `unreal:lint --fix` applies: each rewrites one construct in place to one that means the same
 * (a `virtual` beside `override` dropped, `NULL` as `nullptr`, braces around a statement, a redundant initialiser,
 * specifier or `else` dropped, a boolean expression simplified). A check whose fix renames, moves, retypes or changes a
 * signature (`readability-identifier-naming`, `misc-use-internal-linkage`, `misc-use-anonymous-namespace`,
 * `performance-unnecessary-value-param`, `readability-convert-member-functions-to-static`, `misc-const-correctness`) is
 * left to a person, since its fix can break another translation unit or a Blueprint that reads the name.
 */
const SAFE_FIX_CHECKS = [
  'modernize-concat-nested-namespaces',
  'modernize-redundant-void-arg',
  'modernize-use-bool-literals',
  'modernize-use-default-member-init',
  'modernize-use-equals-default',
  'modernize-use-equals-delete',
  'modernize-use-nullptr',
  'modernize-use-override',
  'modernize-use-using',
  'readability-avoid-const-params-in-decls',
  'readability-braces-around-statements',
  'readability-container-size-empty',
  'readability-else-after-return',
  'readability-redundant-control-flow',
  'readability-redundant-inline-specifier',
  'readability-redundant-member-init',
  'readability-redundant-smartptr-get',
  'readability-redundant-string-init',
  'readability-simplify-boolean-expr',
  'readability-static-accessed-through-instance',
];

/**
 * Whether `--fix` applies the fix of a finding's check.
 */
export const isSafelyFixed = ({ check }: LintFinding) => {
  return Array.contains(SAFE_FIX_CHECKS, check);
};

/**
 * The checks among the findings whose fixes `--fix` applies, each once and sorted.
 */
export const safeFixChecksOf = (findings: readonly LintFinding[]) => {
  return pipe(
    Array.filter(findings, isSafelyFixed),
    Array.map(({ check }) => {
      return check;
    }),
    Array.dedupe,
    Array.sort(String.Order),
  );
};
