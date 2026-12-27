import { assert, describe, it } from '@effect/vitest';

import { namedFiles } from '#src/features/lint/model/named-files.ts';

describe('namedFiles', () => {
  it('gives the path of a glob without a wildcard as it is, whatever is linted', () => {
    assert.deepStrictEqual(namedFiles(['build/compile_commands.json', '.clang-tidy'], ['src/app.cpp']), ['build/compile_commands.json', '.clang-tidy']);
  });

  it('looks for a name behind `**/` in every folder a linted file lies in, each once, and in no other', () => {
    assert.deepStrictEqual(namedFiles(['**/lint.json'], ['native/src/a.cpp', 'native/src/b.cpp', 'app.cpp']), ['lint.json', 'native/lint.json', 'native/src/lint.json']);
  });

  it('takes a leading `!` for a part of the name, as the globs do', () => {
    assert.deepStrictEqual(namedFiles(['!lint.json'], ['app.cpp']), ['!lint.json']);
  });

  it('names nothing for a glob with any other wildcard, braces, an escape or a stray bracket', () => {
    assert.deepStrictEqual(namedFiles(['**/*', '**/*.h', 'src/**/lint.json', '**/{a,b}.json', 'lint.?', '[ab].json', '**/**/lint.json', String.raw`lint\[1\].json`, 'lint[.json'], ['src/app.cpp']), []);
  });
});
