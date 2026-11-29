import { requireChildProcessForceKill } from '#src/app/lint/require-child-process-force-kill.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/require-child-process-force-kill', requireChildProcessForceKill, {
  invalid: [
    {
      code: "import { ChildProcess as Process } from 'effect/process'; const command = Process.make('gh', ['pr', 'view']);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'an aliased import of a subpath',
    },
    {
      code: "const command = ChildProcess.make('gh', ['pr', 'view']);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { cwd });",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
    },
    {
      code: 'const command = ChildProcess.make`gh pr view`;',
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'a tagged template',
    },
    {
      code: 'const command = ChildProcess.make({ cwd })`vp dev`;',
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'a tagged template with options',
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { [key]: grace });",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'a computed key that reads a variable',
    },
  ],
  valid: [
    "const command = ChildProcess.make('vp', ['dev'], { cwd, forceKillAfter: Duration.seconds(5) });",
    "const command = ChildProcess.make('gh', { forceKillAfter: grace });",
    "const command = Command.make('serve');",
    "const command = ChildProcess.make('vp', ['dev'], options);",
    "const command = ChildProcess.make('vp', ['dev'], { ...defaults, cwd });",
    {
      code: 'const forwarded = ChildProcess.make(playwright, command.args, { ...command.options });',
      name: 'the options of another command, spread as they are',
    },
    "const command = ChildProcess.make('vp', ['dev'], { 'forceKillAfter': grace });",
    "const command = ChildProcess.make('vp', ['dev'], { ['forceKillAfter']: grace });",
    'const command = ChildProcess.make({ forceKillAfter: grace })`vp dev`;',
  ],
});
