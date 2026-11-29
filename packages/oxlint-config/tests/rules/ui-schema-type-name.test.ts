import { ruleTester } from '#src/rule-tester.ts';
import { uiSchemaTypeName } from '#src/rules/ui-schema-type-name.ts';

/**
 * The diagnostic of a type alias named apart from its Schema.
 */
const NAME_ERROR = {
  messageId: 'schemaTypeName',
};

ruleTester.run('studio/ui-schema-type-name', uiSchemaTypeName, {
  invalid: [
    {
      code: 'export type NoteEditorState = typeof NoteEditorModel.Type;',
      errors: [
        {
          data: {
            alias: 'NoteEditorState',
            schema: 'NoteEditorModel',
          },
          messageId: 'schemaTypeName',
        },
      ],
    },
    {
      code: 'type HostMessage = typeof SubmissionHostMessage.Type;',
      errors: [NAME_ERROR],
    },
    {
      code: 'type CardInputs = typeof CardProps.Type;',
      errors: [NAME_ERROR],
    },
    {
      code: 'type CardEvent = typeof CardEvents.Type;',
      errors: [NAME_ERROR],
    },
  ],
  valid: [
    'export type NoteEditorModel = typeof NoteEditorModel.Type;',
    'type CardProps = typeof CardProps.Type;',
    'type ViewerImage = typeof ViewerImageSchema.Type;',
    'type Encoded = typeof NoteEditorModel.Encoded;',
    'type Raw = typeof Model.Type;',
    'type Nested = typeof notes.NoteEditorModel.Type;',
    'type Plain = NoteEditorModel;',
  ],
});
