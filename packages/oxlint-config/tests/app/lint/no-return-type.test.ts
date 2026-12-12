import { assert, describe, it } from '@effect/vitest';

import { noReturnType } from '#src/app/lint/no-return-type.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'returnType',
};

describe('house/no-return-type', () => {
  it('names the accepted forms: the type of a schema or decoder and indexed access on a service', () => {
    const message = messageOf(noReturnType, 'returnType');

    assert.include(message, '`typeof Codec.Type`');
    assert.include(message, 'the type the schema module exports');
    assert.include(message, "`ChildProcessSpawner.ChildProcessSpawner['Service']`");
  });

  ruleTester.run('house/no-return-type', noReturnType, {
    invalid: [
      {
        code: 'const make = () => { return 1; }; type Made = ReturnType<typeof make>;',
        errors: [ERROR],
      },
      {
        code: 'type Result = Effect.Success<ReturnType<typeof operation>>;',
        errors: [ERROR],
      },
      {
        code: 'const read = (view: ReturnType<typeof render>) => { return view; };',
        errors: [ERROR],
      },
      {
        code: 'type Item = ReturnType<Group["items"]>[number];',
        errors: [ERROR],
      },
      {
        code: 'type Nested = ReturnType<ReturnType<typeof factory>>;',
        errors: [ERROR, ERROR],
      },
    ],
    valid: [
      'interface Made { readonly value: number }; const make = (): Made => { return { value: 1 }; };',
      'type Result = Effect.Success<typeof program>;',
      'type Shape = Context.Service.Shape<typeof Service>;',
      'type Arguments = Parameters<typeof operation>;',
      'type Returned = Library.ReturnType<string>;',
    ],
  });
});
