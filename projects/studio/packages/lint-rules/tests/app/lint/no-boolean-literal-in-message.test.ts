import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { noBooleanLiteralInMessage } from '#src/app/lint/no-boolean-literal-in-message.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'booleanLiteral',
};

ruleTester.run('studio/no-boolean-literal-in-message', noBooleanLiteralInMessage, {
  invalid: [
    {
      code: 'const send = () => LibrarySelectionEvents.ChangedBusy({ isBusy: true });',
      errors: [ERROR],
      name: 'an event with a true literal',
    },
    {
      code: 'const send = () => LibraryPageMessage.ChangedBusySelected({ isBusy: false });',
      errors: [ERROR],
      name: 'a message with a false literal',
    },
    {
      code: 'const send = () => WidgetAppMessage.Chose({ index: 1, isOpen: true });',
      errors: [ERROR],
      name: 'a message with a boolean literal beside other fields',
    },
  ],
  valid: [
    {
      code: 'const send = (isBusy) => LibrarySelectionEvents.ChangedBusy({ isBusy });',
      name: 'an event with a flag read from a variable',
    },
    {
      code: 'const send = (event) => LibraryPageMessage.ToggledAll({ checked: event.target.checked });',
      name: 'a message with a flag read from the event',
    },
    {
      code: 'const send = () => LibrarySelectionEvents.StartedRun();',
      name: 'an event without a payload',
    },
    {
      code: 'const send = () => LibraryPageMessage.OpenedImage({ index: 1 });',
      name: 'a message with a number',
    },
    {
      code: 'const make = () => Settings.make({ isBusy: true });',
      name: 'a constructor of another family',
    },
    {
      code: 'const make = () => ConfirmationSchema.cases.Closed.make({ isBusy: true });',
      name: 'a case constructor of a schema',
    },
    {
      code: 'const send = () => LibrarySelectionEvents.ChangedBusy({ isBusy: true });',
      filename: 'tests/features/results/ui/library-selection.story.test.ts',
      name: 'a message a test sends',
    },
  ],
});
