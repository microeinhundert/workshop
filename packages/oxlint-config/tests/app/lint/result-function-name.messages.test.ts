import { assert, describe, it } from '@effect/vitest';

import { resultFunctionName } from '#src/app/lint/result-function-name.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

describe('house/result-function-name messages', () => {
  it('names the effect shapes a require name does not fit, the Effect.fn function and the Effect.gen value', () => {
    const message = messageOf(resultFunctionName, 'requireWithoutResult');

    assert.include(message, '`Effect.fn`');
    assert.include(message, '`Effect.gen`');
  });
});
