import { noSilentCommandFailure } from '#src/app/lint/no-silent-command-failure.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'silentCommandFailure',
};

/**
 * The imports of the Command and Effect modules.
 */
const IMPORTS = "import { Command } from '@effect/ui';\nimport { Effect } from 'effect';\n";

ruleTester.run('studio/no-silent-command-failure', noSilentCommandFailure, {
  invalid: [
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => save(note).pipe(Effect.ignore));\n}`,
      errors: [ERROR],
      name: 'a bare Effect.ignore in a Command.Service layer',
    },
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => save(note).pipe(Effect.ignore({ log: true })));\n}`,
      errors: [ERROR],
      name: 'Effect.ignore with a log option',
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(Effect.ignore));`,
      errors: [ERROR],
      name: 'an Effect.ignore in a Command.make body',
    },
    {
      code: `${IMPORTS}const quiet = save.pipe(Effect.ignore);\nexport const MintId = Command.make('notes/MintId', quiet);`,
      errors: [ERROR],
      name: 'an Effect.ignore in a variable the command reads',
    },
    {
      code: `import { Command } from '@effect/ui';\nimport { Effect as Fx } from 'effect';\nexport const MintId = Command.make('notes/MintId', mint.pipe(Fx.ignore));`,
      errors: [ERROR],
      name: 'an aliased import',
    },
  ],
  valid: [
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => save(note).pipe(settleCall({ onFailure: Failed, onSuccess: Saved })));\n}`,
    },
    {
      code: `${IMPORTS}export const warmUp = save.pipe(Effect.ignore);`,
      name: 'an Effect.ignore outside any command',
    },
    {
      code: `import { Command } from '@effect/ui';\nconst Effect = { ignore: (effect) => effect };\nexport const MintId = Command.make('notes/MintId', Effect.ignore(mint));`,
      name: 'an Effect that is not the package',
    },
  ],
});
