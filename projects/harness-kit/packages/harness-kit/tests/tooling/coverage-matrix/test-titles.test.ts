import { assert, describe, it } from '@effect/vitest';

import { declaredTestTitles } from '#tooling/coverage-matrix/test-titles.ts';

describe('Declared test titles', () => {
  it('read the titles a test file declares, whatever the test function and quote', () => {
    const source = "it('a', () => {});\nit.effect(\"b\", () => {});\n  it.effect.each(rows)(`c`, () => {});\ntest('d')\nconst title = 'e';";

    assert.deepStrictEqual(declaredTestTitles(source), ['a', 'b', 'd']);
  });

  it('read a row of an each table as its title template and the literal name of the row', () => {
    const source = "it.each([{ name: 'quoted', source: 'a' }, { source: 'b' }, { name: `plain`, source: 'c' }])('reads $source', () => {});\nit.effect.each<Row>([{ name: 'one' }])('runs', () => {});";

    assert.deepStrictEqual(declaredTestTitles(source), ['reads $source [quoted]', 'reads $source [plain]', 'runs [one]']);
  });
});
