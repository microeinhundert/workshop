import { assert, describe, it } from '@effect/vitest';

import { isTestFile } from '#src/app/lint/test-file.ts';

describe('isTestFile', () => {
  it('accepts a file under a tests folder at the start of the path', () => {
    assert.isTrue(isTestFile('tests/features/a.test.ts'));
  });

  it('accepts a file under a nested tests folder', () => {
    assert.isTrue(isTestFile('/repo/apps/site/tests/a.test.ts'));
  });

  it('accepts a path with Windows separators', () => {
    assert.isTrue(isTestFile(String.raw`C:\repo\tests\a.test.ts`));
  });

  it('rejects a source file', () => {
    assert.isFalse(isTestFile('src/features/a.ts'));
  });

  it('rejects a folder whose name only ends in tests', () => {
    assert.isFalse(isTestFile('src/contests/a.ts'));
  });
});
