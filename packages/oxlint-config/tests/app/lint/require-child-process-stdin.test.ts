import { requireChildProcessStdin } from '#src/app/lint/require-child-process-stdin.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/require-child-process-stdin', requireChildProcessStdin, {
  invalid: [
    {
      code: "import { ChildProcess as Process } from 'effect/process'; const command = Process.make('gh', ['pr', 'view']);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'an aliased import of a subpath',
    },
    {
      code: "const command = ChildProcess.make('gh', ['pr', 'view']);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { cwd, forceKillAfter: grace });",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'options that leave stdin out',
    },
    {
      code: 'const command = ChildProcess.make`gh pr view`;',
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a tagged template',
    },
    {
      code: 'const command = ChildProcess.make({ cwd })`vp dev`;',
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a tagged template with options',
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { [key]: 'ignore' });",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a computed key that reads a variable',
    },
  ],
  valid: [
    "const command = ChildProcess.make('vp', ['dev'], { cwd, stdin: 'ignore' });",
    "const command = ChildProcess.make('gh', { stdin: 'inherit' });",
    "const command = Command.make('serve');",
    "const command = ChildProcess.make('vp', ['dev'], options);",
    "const command = ChildProcess.make('vp', ['dev'], { ...defaults, cwd });",
    {
      code: 'const forwarded = ChildProcess.make(playwright, command.args, { ...command.options });',
      name: 'the options of another command, spread as they are',
    },
    "const command = ChildProcess.make('vp', ['dev'], { 'stdin': 'ignore' });",
    "const command = ChildProcess.make('vp', ['dev'], { ['stdin']: 'ignore' });",
    "const command = ChildProcess.make({ stdin: 'ignore' })`vp dev`;",
  ],
});
