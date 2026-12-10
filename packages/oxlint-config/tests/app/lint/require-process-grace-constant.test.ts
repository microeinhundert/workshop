import { requireProcessGraceConstant } from '#src/app/lint/require-process-grace-constant.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/require-process-grace-constant', requireProcessGraceConstant, {
  invalid: [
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
  ],
  valid: [
    "const command = ChildProcess.make('git', args, { cwd, forceKillAfter: PROCESS_GRACE });",
    "const command = ChildProcess.make('git', args, { forceKillAfter: WRITE_GRACE });",
    "const command = ChildProcess.make('git', args, { forceKillAfter: limits.grace ?? PROCESS_GRACE });",
    "const command = ChildProcess.make('git', args, { forceKillAfter: (PROCESS_GRACE) });",
    'const command = ChildProcess.make({ forceKillAfter: WRITE_GRACE })`vp dev`;',
    {
      code: "const command = ChildProcess.make('git', args, { ...command.options, forceKillAfter: PROCESS_GRACE });",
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
