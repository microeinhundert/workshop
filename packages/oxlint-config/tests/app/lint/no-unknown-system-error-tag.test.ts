import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { noUnknownSystemErrorTag } from '#src/app/lint/no-unknown-system-error-tag.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The failures the rule rejects, one report each: an `Unknown` written beside what a function was given as the cause.
 */
const UNKNOWN_BESIDE_CAUSE = [
  "Effect.tryPromise({ catch: (cause) => PlatformError.systemError({ _tag: 'Unknown', cause, method: 'statfs', module: 'FileSystem' }), try: () => statfs(folder) });",
  "Effect.tryPromise({ catch: (thrown) => PlatformError.systemError({ _tag: 'Unknown', cause: thrown, method: 'rm', module: 'FileSystem' }), try: () => rm(folder) });",
  "Effect.try({ catch: (cause) => new PlatformError.SystemError({ _tag: 'Unknown', cause, method: 'statSync', module: 'FileSystem' }), try: () => statSync(folder) });",
  "const failed = (cause) => PlatformError.systemError({ _tag: 'Unknown', cause, method: 'rm', module: 'FileSystem' }); Effect.tryPromise({ catch: failed, try: () => rm(folder) });",
  "const failedAt = (folder) => (cause) => PlatformError.systemError({ ['_tag']: 'Unknown', cause, method: 'rm', module: 'FileSystem', pathOrDescriptor: folder });",
  "Effect.tryPromise({ catch: (cause) => Refused.make({ reason: PlatformError.systemError({ _tag: 'Unknown', cause, method: 'rm', module: 'FileSystem' }) }), try: () => rm(folder) });",
  "function failed(cause) { return PlatformError.systemError({ _tag: `Unknown`, cause: cause as Error, method: 'rm', module: 'FileSystem' }); }",
  "import { PlatformError as Platform } from 'effect'; Effect.tryPromise({ catch: (cause) => Platform.systemError({ _tag: 'Unknown', cause, method: 'rm', module: 'FileSystem' }), try: () => rm(folder) });",
];

ruleTester.run('house/no-unknown-system-error-tag', noUnknownSystemErrorTag, {
  invalid: Array.map(UNKNOWN_BESIDE_CAUSE, (code) => {
    return {
      code,
      errors: [
        {
          messageId: 'unknownTag',
        },
      ],
    };
  }),
  valid: [
    "Effect.tryPromise({ catch: (cause) => systemFailure({ cause, method: 'statfs', module: 'FileSystem', pathOrDescriptor: folder }), try: () => statfs(folder) });",
    "Effect.tryPromise({ catch: (cause) => PlatformError.systemError({ _tag: tagOf(cause), cause, method: 'rm', module: 'FileSystem' }), try: () => rm(folder) });",
    "Effect.tryPromise({ catch: (cause) => PlatformError.systemError({ _tag: 'NotFound', cause, method: 'rm', module: 'FileSystem' }), try: () => rm(folder) });",
    {
      code: "const lost = Effect.failSync(() => PlatformError.systemError({ _tag: 'Unknown', description: 'the child was lost', method: 'exitCode', module: 'ChildProcess' }));",
      name: 'a failure a stand-in makes up, which holds no cause',
    },
    {
      code: "const signalled = (signal) => PlatformError.systemError({ _tag: 'Unknown', cause: new Error(`signal ${signal}`), method: 'exitCode', module: 'ChildProcess' });",
      name: 'a cause the code builds itself, whose kind it knows',
    },
    {
      code: "const LOST = new Error('lost'); const lost = () => PlatformError.systemError({ _tag: 'Unknown', cause: LOST, method: 'exitCode', module: 'ChildProcess' });",
      name: 'a cause that is no parameter',
    },
    {
      code: "import { PlatformError } from './platform.ts'; Effect.tryPromise({ catch: (cause) => PlatformError.systemError({ _tag: 'Unknown', cause }), try: () => rm(folder) });",
      name: 'a module of the same name that is not Effect’s',
    },
    {
      code: "Effect.tryPromise({ catch: (cause) => PlatformError.systemError({ ...call, _tag: 'Unknown' }), try: () => rm(folder) });",
      name: 'a gap on purpose: a cause that is spread',
    },
  ],
});

describe('house/no-unknown-system-error-tag', () => {
  it('names the function that reads the kind from what was thrown', () => {
    assert.include(messageOf(noUnknownSystemErrorTag, 'unknownTag'), '`systemFailure({ cause, method, module, pathOrDescriptor })` of `@microeinhundert/effect-kit`');
  });
});
