import { assert, describe, it } from '@effect/vitest';

import type { LintFinding } from '#src/features/source-lint/model/lint-finding.ts';
import { isSafelyFixed, safeFixChecksOf } from '#src/features/source-lint/model/lint-fixes.ts';

/**
 * A finding of the given check in the given file.
 */
const findingOf = (check: string, file = 'Source/Perihelion/Private/Score/Cues.cpp'): LintFinding => {
  return {
    check,
    column: 1,
    file,
    line: 1,
    message: 'found',
  };
};

describe('Lint fixes', () => {
  it('isSafelyFixed holds for a check whose fix only rewrites a construct in place, never for one that renames, moves or retypes', () => {
    assert.isTrue(isSafelyFixed(findingOf('modernize-use-override')));
    assert.isTrue(isSafelyFixed(findingOf('modernize-use-nullptr')));
    assert.isTrue(isSafelyFixed(findingOf('readability-braces-around-statements')));
    assert.isFalse(isSafelyFixed(findingOf('readability-identifier-naming')));
    assert.isFalse(isSafelyFixed(findingOf('misc-use-internal-linkage')));
    assert.isFalse(isSafelyFixed(findingOf('performance-unnecessary-value-param')));
    assert.isFalse(isSafelyFixed(findingOf('misc-const-correctness')));
    assert.isFalse(isSafelyFixed(findingOf('clang-diagnostic-error')));
  });

  it('safeFixChecksOf names the safely fixed checks among the findings, each once and sorted, and none where only unsafe ones are', () => {
    const findings = [findingOf('modernize-use-override'), findingOf('readability-identifier-naming'), findingOf('modernize-use-nullptr'), findingOf('modernize-use-override')];

    assert.deepStrictEqual(safeFixChecksOf(findings), ['modernize-use-nullptr', 'modernize-use-override']);
    assert.deepStrictEqual(safeFixChecksOf([findingOf('misc-use-internal-linkage')]), []);
  });
});
