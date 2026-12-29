import { assert, describe, it } from '@effect/vitest';

import { unresolvedNames, unresolvedNamesNotice } from '#src/features/lint-runs/lib/unresolved-names.ts';
import { unindented } from '#src/shared/lib/unindented.ts';

/**
 * A report in Oxlint's compact format, the one it prints when it detects a coding agent: one line per diagnostic.
 */
const COMPACT_REPORT = unindented(`
      tests/a.test.ts:1:1: error house(package-layout): \`tests/a.test.ts\` tests no module.
      tests/a.test.ts:5:12: error typescript(TS2304): Cannot find name 'Effect'.
      tests/a.test.ts:5:12: error typescript(no-unsafe-call): Unsafe call of a(n) \`error\` type typed value.
      src/b.ts:1:20: error typescript(TS2307): Cannot find module './missing.ts' or its corresponding type declarations.
`);

/**
 * The escape that starts a colour of a terminal report.
 */
const ESCAPE = String.fromCodePoint(27);

/**
 * A report in Oxlint's graphical format, coloured as it prints it for a
 * terminal: a header per diagnostic and a frame that names its place.
 */
const GRAPHICAL_REPORT = unindented(`
        ${ESCAPE}[38;2;225;80;80;1m×${ESCAPE}[0m ${ESCAPE}[38;2;225;80;80;1mtypescript(TS2552): Cannot find name 'Efect'. Did you mean 'Effect'?${ESCAPE}[0m
         ╭─[${ESCAPE}[38;2;92;157;255;1mtests/a.test.ts${ESCAPE}[0m:5:12]
       ${ESCAPE}[2m5${ESCAPE}[0m │     return Efect.gen(function* () {
         ╰────
        ${ESCAPE}[38;2;225;80;80;1m×${ESCAPE}[0m ${ESCAPE}[38;2;225;80;80;1mtypescript(no-unsafe-call): Unsafe call of a(n) \`error\` type typed value.${ESCAPE}[0m
         ╭─[${ESCAPE}[38;2;92;157;255;1mtests/a.test.ts${ESCAPE}[0m:5:12]
`);

/**
 * The same kind of report drawn for a pipe: no colours, and the frame drawn in ASCII.
 */
const PLAIN_GRAPHICAL_REPORT = unindented(`
        x typescript(TS2304): Cannot find name 'Effect'.
         ,-[tests/a.test.ts:5:12]
       5 |     return Effect.gen(function* () {
`);

describe('unresolvedNames', () => {
  it('lists the names and modules TypeScript cannot resolve in a compact report, each at its place', () => {
    assert.deepStrictEqual(unresolvedNames(COMPACT_REPORT), ["tests/a.test.ts:5:12: typescript(TS2304): Cannot find name 'Effect'.", "src/b.ts:1:20: typescript(TS2307): Cannot find module './missing.ts' or its corresponding type declarations."]);
  });

  it('reads the place of a graphical report from the frame after the diagnostic, without its colours', () => {
    assert.deepStrictEqual(unresolvedNames(GRAPHICAL_REPORT), ["tests/a.test.ts:5:12: typescript(TS2552): Cannot find name 'Efect'. Did you mean 'Effect'?"]);
  });

  it('reads the place of a graphical report drawn for a pipe', () => {
    assert.deepStrictEqual(unresolvedNames(PLAIN_GRAPHICAL_REPORT), ["tests/a.test.ts:5:12: typescript(TS2304): Cannot find name 'Effect'."]);
  });

  it('lists nothing for a report whose names all resolve', () => {
    assert.deepStrictEqual(unresolvedNames('src/a.ts:1:1: error eslint(no-console): Unexpected console statement.\n'), []);
  });

  describe('unresolvedNamesNotice', () => {
    it('says the type-aware reports follow from the unresolved name and lists it to fix first', () => {
      assert.strictEqual(
        unresolvedNamesNotice(["tests/a.test.ts:5:12: typescript(TS2304): Cannot find name 'Effect'."]),
        "TypeScript cannot resolve 1 name or module in the report above, and the type-aware reports at the same places (`no-unsafe-*`, `effecttsgo(…)`) follow from it; fix these first:\n  tests/a.test.ts:5:12: typescript(TS2304): Cannot find name 'Effect'.",
      );
    });

    it('counts several in the plural', () => {
      assert.strictEqual(
        unresolvedNamesNotice(['a.ts:1:1: typescript(TS2304): x', 'b.ts:1:1: typescript(TS2307): y']),
        'TypeScript cannot resolve 2 names or modules in the report above, and the type-aware reports at the same places (`no-unsafe-*`, `effecttsgo(…)`) follow from them; fix these first:\n  a.ts:1:1: typescript(TS2304): x\n  b.ts:1:1: typescript(TS2307): y',
      );
    });
  });
});
