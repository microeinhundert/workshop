import { uiDefinitionName } from '#src/app/lint/ui-definition-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of the Command and Mount modules.
 */
const UI = "import { Command, Mount } from '@effect/ui';\n";

/**
 * The diagnostic of a definition named apart from its binding.
 */
const NAME_ERROR = {
  messageId: 'definitionName',
};

ruleTester.run('studio/ui-definition-name', uiDefinitionName, {
  invalid: [
    {
      code: `${UI}const DrawChart = Mount.make('Draw', {}, draw);`,
      errors: [
        {
          data: {
            binding: 'DrawChart',
            name: 'Draw',
          },
          messageId: 'definitionName',
        },
      ],
    },
    {
      code: `${UI}const TrackPointer = Mount.makeStream('notes/Track', {}, track);`,
      errors: [NAME_ERROR],
    },
    {
      code: `${UI}export const MintId = Command.make('notes/MintNoteId', body);`,
      errors: [NAME_ERROR],
    },
    {
      code: `${UI}export class SaveNote extends Command.Service<SaveNote>()('notes/Save', options) {}`,
      errors: [NAME_ERROR],
    },
    {
      code: "import * as Ui from '@effect/ui';\nconst Measure = Ui.Mount.make('MeasureBox', {}, measure);",
      errors: [NAME_ERROR],
    },
  ],
  valid: [
    `${UI}const DrawChart = Mount.make('DrawChart', {}, draw);`,
    `${UI}export const MintId = Command.make('@studio/site/notes/MintId', body);`,
    `${UI}export class SaveNote extends Command.Service<SaveNote>()('notes/SaveNote', options) {}`,
    "import { Command } from 'effect/unstable/cli';\nconst runCommand = Command.make('run', options);",
    `${UI}const DrawChart = Mount.make(name, {}, draw);`,
    `${UI}class Base extends Other()('notes/Save') {}`,
  ],
});
