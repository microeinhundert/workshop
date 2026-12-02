import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { requireSettleCall } from '#src/app/lint/require-settle-call.ts';

/**
 * The diagnostic of a hand-written settle.
 */
const SETTLE_ERROR = {
  messageId: 'handWrittenSettle',
};

/**
 * The imports of the Command and Effect modules.
 */
const IMPORTS = "import { Command } from '@effect/ui';\nimport { Effect } from 'effect';\n";

/**
 * The match a command settles its call with by hand.
 */
const MATCH = 'Effect.match({ onFailure: () => Failed(), onSuccess: () => Saved() })';

ruleTester.run('studio/require-settle-call', requireSettleCall, {
  invalid: [
    {
      code: "import { Command } from '@effect/ui';\nimport { match } from 'effect/Effect';\nexport const MintId = Command.make('notes/MintId', mint.pipe(match(cases)));",
      errors: [SETTLE_ERROR],
      name: 'a named match import',
    },
    {
      code: `${IMPORTS}const { matchEffect } = Effect;\nexport const MintId = Command.make('notes/MintId', mint.pipe(matchEffect(cases)));`,
      errors: [SETTLE_ERROR],
      name: 'a destructured matchEffect',
    },
    {
      code: `${IMPORTS}const minted = mint.pipe(${MATCH});\nexport const MintId = Command.make('notes/MintId', minted);`,
      errors: [SETTLE_ERROR],
      name: 'a handler defined outside the Command.make call',
    },
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => save(note).pipe(${MATCH}));\n}`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', { run: (note) => save(note).pipe(${MATCH}) }) {}`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const SaveNote = class extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => Effect.match(save(note), cases));\n};`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(${MATCH}));`,
      errors: [SETTLE_ERROR],
    },
    {
      code: "import * as Ui from '@effect/ui';\nimport * as Fx from 'effect/Effect';\nexport const MintId = Ui.Command.make('notes/MintId', mint.pipe(Fx.match(cases)));",
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(Effect.matchCause(cases)));`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(Effect.matchEager(cases)));`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(Effect.matchCauseEager(cases)));`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(Effect.matchCauseEffect(cases)));`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export const MintId = Command.make('notes/MintId', mint.pipe(Effect.matchCauseEffectEager(cases)));`,
      errors: [SETTLE_ERROR],
    },
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => save(note).pipe(Effect.matchEffect({ onFailure: () => Effect.succeed(Failed()), onSuccess: () => Effect.succeed(Saved()) })));\n}`,
      errors: [SETTLE_ERROR],
    },
  ],
  valid: [
    {
      code: `${IMPORTS}export class CopyLink extends Command.Service<CopyLink>()('links/CopyLink', options) {\n  static readonly layer = this.toLayer((link) => copyToClipboard(link).pipe(Effect.as(Copied()), Effect.catchTag('ClipboardRefused', toFailureMessage)));\n}`,
      name: 'a browser-only command ends with Effect.as and Effect.catchTag where its failure is no Studio call failure',
    },
    {
      code: `${IMPORTS}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {\n  static readonly layer = this.toLayer((note) => save(note).pipe(settleCall({ onFailure: Failed, onSuccess: Saved })));\n}`,
    },
    {
      code: `${IMPORTS}const settled = ${MATCH};\nexport class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {}`,
    },
    {
      code: `${IMPORTS}export const answer = save(note).pipe(${MATCH});`,
    },
    {
      code: `${IMPORTS}export class Notes extends Context.Service<Notes>()('Notes', { make: save.pipe(${MATCH}) }) {}`,
    },
    {
      code: `import { Command } from '@effect/ui';\nconst Effect = { match: (cases) => cases };\nexport const MintId = Command.make('notes/MintId', Effect.match(cases));`,
    },
  ],
});
