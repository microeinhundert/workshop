import { pastTenseMessages } from '#src/app/lint/past-tense-messages.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of the schema module.
 */
const UI_SCHEMA = "import { UiSchema } from '@effect/ui';\n";

ruleTester.run('studio/past-tense-messages', pastTenseMessages, {
  invalid: [
    {
      code: `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ SaveNote: {} }) satisfies NoteUnion;`,
      errors: [
        {
          messageId: 'instructionTag',
        },
      ],
      name: 'an enum inside satisfies',
    },
    {
      code: `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ SaveNote: {} }) as NoteUnion;`,
      errors: [
        {
          messageId: 'instructionTag',
        },
      ],
      name: 'an enum inside a type assertion',
    },
    {
      code: `${UI_SCHEMA}const { TaggedEnum } = UiSchema;\nexport const NoteMessage = TaggedEnum({ SaveNote: {} });`,
      errors: [
        {
          messageId: 'instructionTag',
        },
      ],
      name: 'a destructured TaggedEnum',
    },
    {
      code: `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ [\`SaveNote\`]: {} });`,
      errors: [
        {
          data: {
            tag: 'SaveNote',
          },
          messageId: 'instructionTag',
        },
      ],
      name: 'a template key',
    },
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
    `${UI_SCHEMA}export const CheckoutMessage = UiSchema.TaggedEnum({ PaidOrder: {}, SaidHello: {}, ToldStory: {}, FeltChange: {} });`,
    `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ [key]: {}, [\`Save\${name}\`]: {} });`,
    `${UI_SCHEMA}export const GroupMessage = UiSchema.TaggedEnum({ KeptGroup: {}, FoundGroupGenerating: {}, Sent: {} });`,
    `${UI_SCHEMA}export const ToastRequestSchema = UiSchema.TaggedEnum({ Show: {} });`,
    "import { UiSchema } from './ui-schema.ts';\nexport const NoteMessage = UiSchema.TaggedEnum({ Save: {} });",
    `${UI_SCHEMA}export const NoteMessage = UiSchema.TaggedEnum({ [tag]: {} });`,
  ],
});
