import { noRawGitCommand } from '#src/app/lint/no-raw-git-command.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a rejected git command reports.
 */
const GIT = {
  data: {
    program: 'git',
  },
  messageId: 'rawCommand',
};

/**
 * The diagnostic a rejected `gh` command reports.
 */
const GH = {
  data: {
    program: 'gh',
  },
  messageId: 'rawCommand',
};

ruleTester.run('house/no-raw-git-command', noRawGitCommand, {
  invalid: [
    {
      code: "const command = ChildProcess.make('git', ['status'], { stdin: 'ignore' });",
      errors: [GIT],
      name: 'a git command made in place',
    },
    {
      code: "import { ChildProcess as Process } from 'effect/process'; const command = Process.make('gh', args, options);",
      errors: [GH],
      name: 'a gh command made through an aliased import',
    },
    {
      code: "const GH = 'gh'; const command = ChildProcess.make(GH, ['api', path], options);",
      errors: [GH],
      name: 'a program held in a constant of the file',
    },
    {
      code: 'const command = ChildProcess.make`git status --short`;',
      errors: [GIT],
      name: 'a git command written as a template',
    },
    {
      code: "const head = run('git', ['rev-parse', 'HEAD'], folder);",
      errors: [GIT],
      name: 'a helper given the program and its arguments',
    },
    {
      code: "const token = printedBy(spawner, 'gh', ['auth', 'token']);",
      errors: [GH],
      name: 'a helper given the program after another argument',
    },
    {
      code: "const head = runCommand(spawner, ['git', 'rev-parse', 'HEAD'], folder);",
      errors: [GIT],
      name: 'a helper given a command line that starts with git',
    },
    {
      code: "const command = ChildProcess.make('git' as string, args, options);",
      errors: [GIT],
      name: 'a program behind a type assertion',
    },
  ],
  valid: [
    "const command = ChildProcess.make('npm', ['pack'], options);",
    'const command = ChildProcess.make(program, args, options);',
    "import { program as GIT } from './programs.ts'; const command = ChildProcess.make(GIT, args, options);",
    "const head = headCommit(root, deadline); const listed = gitStdout(root, ['ls-files'], deadline);",
    "const report = unfinishedReport('git', reason);",
    "const failure = callFailureFields('gh', operation, message);",
    "const isGit = programName(program) === 'git';",
    "const call = { argv: ['gh', 'pr', 'view'] };",
    "import { ChildProcess } from './process.ts'; const command = ChildProcess.make('git', args);",
    "const tools = list(['npm', 'git']);",
    'const command = ChildProcess.make`npm pack`;',
  ],
});
