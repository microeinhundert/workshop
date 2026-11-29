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
    {
      code: "const args = ['pr', 'view']; const command = ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'arguments held in a const of an array literal',
    },
    {
      code: "const args = ['pr', 'view'] as const; const command = ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'arguments held in a const of an array literal as const',
    },
    {
      code: "const run = (args: readonly string[]) => ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'arguments held in a parameter typed as a readonly array',
    },
    {
      code: "const run = (args: string[]) => ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'arguments held in a parameter typed as an array',
    },
    {
      code: "const run = (args: Array<string>) => ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'arguments held in a parameter typed as Array of strings',
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { forceKillAfter: undefined });",
      errors: [
        {
          messageId: 'missingForceKill',
        },
      ],
      name: 'the option given undefined, which falls back to its default',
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
    {
      code: "const run = (options) => ChildProcess.make('gh', options);",
      name: 'a parameter without a type, taken as options the rule cannot see',
    },
    {
      code: "const run = (options: CommandOptions) => ChildProcess.make('gh', options);",
      name: 'a parameter typed as options',
    },
    {
      code: "import { args } from './args.ts'; const command = ChildProcess.make('gh', args);",
      name: 'an imported name, taken as options the rule cannot see',
    },
    {
      code: "const args = ['pr']; const command = ChildProcess.make('gh', args, { forceKillAfter: grace });",
      name: 'arguments held in a const, with options after them',
    },
  ],
});
