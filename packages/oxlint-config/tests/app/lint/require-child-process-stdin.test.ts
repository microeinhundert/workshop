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
    {
      code: "const args = ['pr', 'view']; const command = ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'arguments held in a const of an array literal',
    },
    {
      code: "const args = ['pr', 'view'] as const; const command = ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'arguments held in a const of an array literal as const',
    },
    {
      code: "const run = (args: readonly string[]) => ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'arguments held in a parameter typed as a readonly array',
    },
    {
      code: "const run = (args: string[]) => ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'arguments held in a parameter typed as an array',
    },
    {
      code: "const run = (args: Array<string>) => ChildProcess.make('gh', args);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'arguments held in a parameter typed as Array of strings',
    },
    {
      code: "const command = ChildProcess.pipeTo(ChildProcess.make('cat'), ChildProcess.make('grep', ['x'], { stdin: 'ignore' }));",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a pipeTo source without stdin',
    },
    {
      code: "const grep = ChildProcess.make('grep', ['x']); const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(grep));",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a destination bound to a name, which the rule does not see',
    },
    {
      code: "const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(ChildProcess.make('grep', ['x']), { to: 'fd3' }));",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a destination piped to fd3, which keeps its own stdin',
    },
    {
      code: "const command = ChildProcess.pipeTo(ChildProcess.make('cat', { stdin: 'ignore' }), ChildProcess.make('grep', ['x']), { to: 'fd3' });",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a data-first destination piped to fd3',
    },
    {
      code: "const dest = ChildProcess.make('grep', ['x'], { stdin: 'ignore' }); const command = ChildProcess.pipeTo(ChildProcess.make('cat'), dest);",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'a source without stdin before a destination bound to a name',
    },
    {
      code: "const command = ChildProcess.make('vp', ['dev'], { stdin: undefined });",
      errors: [
        {
          messageId: 'missingStdin',
        },
      ],
      name: 'the option given undefined, which falls back to its default',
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
      code: "const args = ['pr']; const command = ChildProcess.make('gh', args, { stdin: 'ignore' });",
      name: 'arguments held in a const, with options after them',
    },
    {
      code: "const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(ChildProcess.make('grep', ['x'], { stdin: 'ignore' })));",
      name: 'a pipe source with stdin set and a destination without it',
    },
    {
      code: "const command = ChildProcess.pipeTo(ChildProcess.make('cat', { stdin: 'ignore' }), ChildProcess.make('grep', ['x']));",
      name: 'a destination of the data-first pipeTo',
    },
    {
      code: "const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(ChildProcess.make`grep x`, { from: 'stderr' }));",
      name: 'a template destination with pipeTo options',
    },
    {
      code: "const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(ChildProcess.make({ cwd })`grep x`));",
      name: 'a template destination with options',
    },
    {
      code: "const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(ChildProcess.make('grep', ['x']), { to: 'stdin' }));",
      name: 'a destination piped to stdin by name',
    },
    {
      code: "const command = ChildProcess.make('cat', { stdin: 'ignore' }).pipe(ChildProcess.pipeTo(ChildProcess.make('grep', ['x']), pipeOptions));",
      name: 'a data-last destination with options held in a variable',
    },
    {
      code: "const src = ChildProcess.make('cat', { stdin: 'ignore' }); const command = ChildProcess.pipeTo(src, ChildProcess.make('grep', ['x']));",
      name: 'a data-first call whose source is bound to a name',
    },
    {
      code: "const command = ChildProcess.pipeTo(ChildProcess.make('cat', { stdin: 'ignore' }), ChildProcess.make`grep x`, pipeOptions);",
      name: 'a data-first call with options held in a variable',
    },
  ],
});
