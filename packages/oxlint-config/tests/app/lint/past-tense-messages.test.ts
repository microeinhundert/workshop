import { pastTenseMessages } from '#src/app/lint/past-tense-messages.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of the schema module.
 */
const UI_SCHEMA = "import { UiSchema } from '@effect/ui';\n";

ruleTester.run('studio/past-tense-messages', pastTenseMessages, {
  invalid: [
    {
      code: `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ ClickedSave: {}, SetBody: { body: Schema.String } });`,
      errors: [
        {
          data: {
            tag: 'SetBody',
          },
          messageId: 'instructionTag',
        },
      ],
    },
    {
      code: `${UI_SCHEMA}export const SelectEvents = UiSchema.TaggedEnum({ Open: {}, 'Close': {} });`,
      errors: [
        {
          messageId: 'instructionTag',
        },
        {
          messageId: 'instructionTag',
        },
      ],
    },
    {
      code: `${UI_SCHEMA}const HostMessage = UiSchema.TaggedEnum({ NeedRefresh: {} });`,
      errors: [
        {
          messageId: 'instructionTag',
        },
      ],
    },
    {
      code: "import * as Ui from '@effect/ui';\nconst PageMessages = Ui.UiSchema.TaggedEnum({ GoHome: {} });",
      errors: [
        {
          messageId: 'instructionTag',
        },
      ],
    },
  ],
  valid: [
    `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ ClickedDiscard: {}, SucceededSaveNote: {}, FailedSaveNote: {}, RequestedClose: {} });`,
    `${UI_SCHEMA}export const GroupMessage = UiSchema.TaggedEnum({ KeptGroup: {}, FoundGroupGenerating: {}, Sent: {} });`,
    `${UI_SCHEMA}export const ToastRequestSchema = UiSchema.TaggedEnum({ Show: {} });`,
    "import { UiSchema } from './ui-schema.ts';\nexport const NoteMessage = UiSchema.TaggedEnum({ Save: {} });",
    `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ [tag]: {} });`,
  ],
});
