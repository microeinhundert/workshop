import { Array, HashSet, Option, pipe, String, Tuple } from 'effect';

import type { LintFinding, UnitFindings } from '#src/features/source-lint/model/lint-finding.ts';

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
 * Whether a finding lies in a header, which other files include.
 */
export const isInHeader = ({ file }: LintFinding) => {
  return String.endsWith(file, '.h');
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

/**
 * The findings of translation units, each once: a header's is reported by every unit that includes it.
 */
export const findingsOf = (units: readonly UnitFindings[]) => {
  return HashSet.fromIterable(
    Array.flatMap(units, ({ findings }) => {
      return findings;
    }),
  );
};

/**
 * What is left of translation units not read again after the fixes, once the
 * units that were have told of the given findings, fixed or still there.
 */
export const untold = (units: readonly UnitFindings[], told: HashSet.HashSet<LintFinding>) => {
  return Array.map(units, ({ file, findings }): UnitFindings => {
    return {
      file,
      findings: Array.filter(findings, (finding) => {
        return !HashSet.has(told, finding);
      }),
    };
  });
};

/**
 * The translation units to read again beside those a fix run went through, whose
 * findings are told already: a fix moves what stands below it, so where units
 * report something else in a file a fix changed, the first of them is read for all.
 */
export const movedUnits = (units: readonly UnitFindings[], told: HashSet.HashSet<LintFinding>, fixed: HashSet.HashSet<LintFinding>) => {
  const changedFiles = HashSet.map(fixed, ({ file }) => {
    return file;
  });

  const [, chosen] = Array.mapAccum(units, told, (toldBefore, unit) => {
    const mayHaveMoved = Array.some(unit.findings, (finding) => {
      return HashSet.has(changedFiles, finding.file) && !HashSet.has(toldBefore, finding);
    });

    if (!mayHaveMoved) {
      return Tuple.make(toldBefore, Option.none<UnitFindings>());
    }

    return Tuple.make(HashSet.union(toldBefore, findingsOf([unit])), Option.some(unit));
  });

  return Array.getSomes(chosen);
};
