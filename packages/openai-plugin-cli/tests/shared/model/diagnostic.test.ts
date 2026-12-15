import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { diagnosticsOf, failure, isFailure, warning } from '#src/shared/model/diagnostic.ts';

describe('Diagnostics', () => {
  it('tells errors from warnings', () => {
    const diagnostics = [failure('plugin_name_missing', 'plugin.json', 'name is required'), warning('skill_file_ignored', 'skills/notes.txt', 'is ignored')];
    assert.deepStrictEqual(diagnosticsOf(diagnostics, 'warning'), [warning('skill_file_ignored', 'skills/notes.txt', 'is ignored')]);
    assert.deepStrictEqual(Array.map(diagnostics, isFailure), [true, false]);
  });

  it('builds diagnostics with their severity', () => {
    assert.deepStrictEqual(failure('code', 'file', 'message'), {
      code: 'code',
      file: 'file',
      message: 'message',
      severity: 'error',
    });
    assert.deepStrictEqual(warning('code', 'file', 'message'), {
      code: 'code',
      file: 'file',
      message: 'message',
      severity: 'warning',
    });
    assert.deepStrictEqual(diagnosticsOf([failure('code', 'file', 'message')], 'error'), [failure('code', 'file', 'message')]);
  });
});
