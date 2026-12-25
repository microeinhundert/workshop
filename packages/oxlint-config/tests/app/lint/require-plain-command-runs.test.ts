import { requirePlainCommandRuns } from '#src/app/lint/require-plain-command-runs.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'colouredRuns',
};

ruleTester.run('house/require-plain-command-runs', requirePlainCommandRuns, {
  invalid: [
    {
      code: "import { Command } from 'effect/cli'; const kit = Command.runWith(kitCommand, { version: '0.0.0' });",
      errors: [
        {
          message:
            'These runs print the help and the errors under the formatter of the terminal, whose colours change with `FORCE_COLOR`, so an assertion on the text passes on one machine and fails on another. Run the command with `commandRuns(command)` of `@microeinhundert/test-kit`, which prints without colours, or provide `CliOutput.defaultFormatter({ colors: false })` as the `CliOutput.Formatter`.',
        },
      ],
      name: 'runs under the terminal’s formatter',
    },
    {
      code: "import { Command as Cli } from 'effect/cli'; const kit = kitCommand.pipe(Cli.runWith({ version: '0.0.0' }));",
      errors: [ERROR],
      name: 'the data-last form under an aliased import',
    },
  ],
  valid: [
    {
      code: "import { commandRuns } from '@microeinhundert/test-kit'; const kit = commandRuns(kitCommand);",
      name: 'the kit’s runs',
    },
    {
      code: "import { CliOutput, Command } from 'effect/cli'; const kit = (args) => Command.runWith(kitCommand, { version: '0.0.0' })(args).pipe(Effect.provideService(CliOutput.Formatter, CliOutput.defaultFormatter({ colors: false })));",
      name: 'runs under a formatter of their own',
    },
    {
      code: "import { Command } from 'effect/cli'; const kit = Command.runWith(kitCommand, { renderErrors: false, version: '0.0.0' });",
      name: 'runs that print no error',
    },
    {
      code: "import { Command } from './command.ts'; const kit = Command.runWith(kitCommand, { version: '0.0.0' });",
      name: 'the function of another module',
    },
  ],
});
