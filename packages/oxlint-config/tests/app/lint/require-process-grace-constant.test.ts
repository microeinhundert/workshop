import { assert, describe, it } from '@effect/vitest';

import { requireProcessGraceConstant } from '#src/app/lint/require-process-grace-constant.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

ruleTester.run('house/require-process-grace-constant', requireProcessGraceConstant, {
  invalid: [
    {
      code: "const PROCESS_GRACE = Duration.seconds(5); const command = ChildProcess.make('git', args, { forceKillAfter: PROCESS_GRACE });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a local constant of the same name',
    },
    {
      code: "import { PROCESS_GRACE } from './grace.ts'; const command = ChildProcess.make('git', args, { forceKillAfter: PROCESS_GRACE });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'an import of the name from another module',
    },
    {
      code: "import * as Other from './grace.ts'; const command = ChildProcess.make('git', args, { forceKillAfter: Other.PROCESS_GRACE });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a member of another module',
    },
    {
      code: "const command = ChildProcess.make('git', args, { forceKillAfter: Duration.seconds(5) });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a duration written in place',
    },
    {
      code: "const SHUTDOWN_GRACE = Duration.seconds(2); const command = ChildProcess.make('git', args, { forceKillAfter: SHUTDOWN_GRACE });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a constant of the module',
    },
    {
      code: "const command = ChildProcess.make('git', args, { forceKillAfter });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'the shorthand of a binding',
    },
    {
      code: "const command = ChildProcess.make('git', args, { forceKillAfter: limits.grace });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a value of the caller',
    },
    {
      code: "const command = ChildProcess.make('git', args, { forceKillAfter: limits.grace ?? Duration.seconds(1) });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a fallback that is no constant',
    },
    {
      code: "const command = ChildProcess.make('git', args, { 'forceKillAfter': Duration.seconds(5) });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a string key',
    },
    {
      code: 'const command = ChildProcess.make({ forceKillAfter: Duration.seconds(5) })`vp dev`;',
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a tagged template with options',
    },
    {
      code: "const command = ChildProcess.make('git', args, { forceKillAfter: Duration.seconds(5) as Duration.Duration });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a value under a type assertion',
    },
    {
      code: "import { WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('tidy', args, { forceKillAfter: writes ? WRITE_GRACE : Duration.seconds(1) });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a choice whose other branch is a duration of the module',
    },
    {
      code: "import { WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('tidy', args, { forceKillAfter: writes ? undefined : WRITE_GRACE });",
      errors: [
        {
          messageId: 'unlistedGrace',
        },
      ],
      name: 'a choice whose first branch sets no grace',
    },
    {
      code: "const command = ChildProcess.make('git', ['status'], { forceKillAfter: Duration.seconds(5) });",
      errors: [
        {
          message:
            'Give `forceKillAfter` effect-kit’s `PROCESS_GRACE` (the default) or `WRITE_GRACE` (a command whose stop must not cut off a write), not a duration of this module; a command that writes in one mode only chooses between them in place (`writes ? WRITE_GRACE : PROCESS_GRACE`). Import them from `@microeinhundert/effect-kit`. A relative import of the constant is not recognised, and a package that cannot import effect-kit turns this rule off for the file in its configuration, with the reason.',
        },
      ],
      name: 'the message names the two constants and the choice between them',
    },
  ],
  valid: [
    {
      code: "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('tidy', args, { forceKillAfter: writes ? WRITE_GRACE : PROCESS_GRACE });",
      name: 'a choice between the two constants',
    },
    {
      code: "import * as EffectKit from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { forceKillAfter: EffectKit.PROCESS_GRACE });",
      name: 'a member of a namespace import',
    },
    {
      code: "import { WRITE_GRACE as GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { forceKillAfter: GRACE });",
      name: 'an aliased import',
    },
    "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { cwd, forceKillAfter: PROCESS_GRACE });",
    "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { forceKillAfter: WRITE_GRACE });",
    "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { forceKillAfter: limits.grace ?? PROCESS_GRACE });",
    "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { forceKillAfter: (PROCESS_GRACE) });",
    "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make({ forceKillAfter: WRITE_GRACE })`vp dev`;",
    {
      code: "import { PROCESS_GRACE, WRITE_GRACE } from '@microeinhundert/effect-kit'; const command = ChildProcess.make('git', args, { ...command.options, forceKillAfter: PROCESS_GRACE });",
      name: 'a spread beside the option',
    },
    {
      code: "const command = ChildProcess.make('git', args, options);",
      name: 'options the rule cannot see into',
    },
    {
      code: "const command = ChildProcess.make('git', args, { cwd });",
      name: 'no option, which house/require-child-process-force-kill reports',
    },
    {
      code: "const command = Command.make('serve', { forceKillAfter: Duration.seconds(5) });",
      name: 'a make of another module',
    },
  ],
});

describe('house/require-process-grace-constant message', () => {
  it('names the import the constants must come from', () => {
    assert.include(messageOf(requireProcessGraceConstant, 'unlistedGrace'), 'Import them from `@microeinhundert/effect-kit`');
  });

  it('says a relative import is not recognised', () => {
    assert.include(messageOf(requireProcessGraceConstant, 'unlistedGrace'), 'A relative import of the constant is not recognised');
  });
});
