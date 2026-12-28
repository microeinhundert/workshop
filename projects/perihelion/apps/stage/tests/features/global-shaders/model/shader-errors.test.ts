import { assert, describe, it } from '@effect/vitest';
import { Array, Option, String } from 'effect';

import { shaderErrorsOf } from '#src/features/global-shaders/model/shader-errors.ts';
import { ASSERTION_CRASH_LOG } from '#tests/helpers/crash-logs.ts';
import { COMPILED_LOG, STRUCT_CHOICE_ERRORS, STRUCT_CHOICE_LOG } from '#tests/helpers/shader-logs.ts';

describe('The errors of the global shaders in a log', () => {
  it('are the compiler’s own text, with the file, the line and the column, without the folder the engine dumped to', () => {
    assert.deepStrictEqual(shaderErrorsOf(STRUCT_CHOICE_LOG), Option.some(STRUCT_CHOICE_ERRORS));
  });

  it('are read whole where the log ends with them', () => {
    const untilCrash = Array.headNonEmpty(String.split(STRUCT_CHOICE_LOG, '\n[2026.12.27-09.11.45:218]'));

    assert.deepStrictEqual(shaderErrorsOf(untilCrash), Option.some(STRUCT_CHOICE_ERRORS));
  });

  it('are none in the log of a run whose shaders compiled, nor in that of another crash', () => {
    assert.deepStrictEqual(shaderErrorsOf(COMPILED_LOG), Option.none());
    assert.deepStrictEqual(shaderErrorsOf(ASSERTION_CRASH_LOG), Option.none());
  });
});
