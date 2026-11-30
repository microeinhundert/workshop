import { commandInIssuerFile } from '#src/app/lint/command-in-issuer-file.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a Command outside its issuer.
 */
const COMMAND_ERROR = {
  messageId: 'commandOutsideIssuer',
};

/**
 * The import of the Command module.
 */
const COMMAND = "import { Command } from '@effect/ui';\n";

/**
 * A component that issues the Commands beside it.
 */
const ISSUER = "import { Html } from '@effect/ui/html';\nexport const Card = Html.component(definition).make(behaviour);\n";

ruleTester.run('studio/command-in-issuer-file', commandInIssuerFile, {
  invalid: [
    {
      code: `${COMMAND}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {}`,
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/ui/note-commands.ts',
    },
    {
      code: `${COMMAND}export const MintId = Command.make('notes/MintId', body);`,
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/model/ids.ts',
    },
    {
      code: "import * as Ui from '@effect/ui';\nexport const MintId = Ui.Command.make('notes/MintId', body);",
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/ui/ids.ts',
    },
    {
      code: "import { make } from '@effect/ui/Command';\nexport const MintId = make('notes/MintId', body);",
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/ui/ids.ts',
      name: 'a named import of make',
    },
    {
      code: "import { make as makeCommand } from '@effect/ui/Command';\nexport const MintId = makeCommand('notes/MintId', body);",
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/ui/ids.ts',
      name: 'an aliased named import of make',
    },
    {
      code: "import { Service } from '@effect/ui/Command';\nexport class SaveNote extends Service<SaveNote>()('notes/SaveNote', options) {}",
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/ui/note-commands.ts',
      name: 'a named import of Service',
    },
    {
      code: `${COMMAND}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {}`,
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/client/note-commands.ts',
      name: 'a Command.Service in a client directory',
    },
    {
      code: `${COMMAND}export const choice = (decide) => Command.make('notes/Choose', decide);`,
      errors: [COMMAND_ERROR],
      filename: 'src/features/notes/client/note-choice.ts',
      name: 'a Command.make in a client directory',
    },
  ],
  valid: [
    {
      code: `${COMMAND}import { Html } from '@effect/ui/html';\nexport default Html.component(definition).make(behaviour);\nexport const MintId = Command.make('notes/MintId', body);`,
      filename: 'src/features/notes/ui/ids.ts',
      name: 'a Command beside a component in the default export',
    },
    {
      code: `${COMMAND}import { Html } from '@effect/ui/html';\nexport const cardOf = () => { return Html.component(definition).make(behaviour); };\nexport const MintId = Command.make('notes/MintId', body);`,
      filename: 'src/features/notes/ui/ids.ts',
      name: 'a Command beside a component returned from a factory',
    },
    {
      code: `${COMMAND}${ISSUER}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {}`,
      filename: 'src/features/notes/ui/card/card.ts',
    },
    {
      code: `${COMMAND}export const NOTE_SAVE = { mode: 'queue' satisfies Command.Mode };`,
      filename: 'src/features/notes/client/note-save.ts',
      name: 'the pieces a Command is built from in a client directory',
    },
    {
      code: `${COMMAND}export const ended = Command.asNoop(task);`,
      filename: 'src/features/notes/ui/ended.ts',
    },
    {
      code: "import { make } from './local-command.ts';\nexport const MintId = make('MintId');",
      filename: 'src/features/notes/ui/ids.ts',
    },
    {
      code: "const Command = { make: (name) => name };\nexport const MintId = Command.make('MintId');",
      filename: 'src/features/notes/ui/ids.ts',
    },
  ],
});
