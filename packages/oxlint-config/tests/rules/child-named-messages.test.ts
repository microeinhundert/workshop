import { ruleTester } from '#src/rule-tester.ts';
import { childNamedMessages } from '#src/rules/child-named-messages.ts';

ruleTester.run('studio/child-named-messages', childNamedMessages, {
  invalid: [
    {
      code: 'Viewer(h, { onEmit: { RequestedClose: () => { return PageMessage.ClosedViewer(); } } });',
      errors: [
        {
          data: {
            event: 'RequestedClose',
            tag: 'ClosedViewer',
          },
          messageId: 'unnamedChild',
        },
      ],
    },
    {
      code: 'Viewer(h, { onEmit: { Showed: ({ index }) => PageMessage.Showed({ index }) } });',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
    },
    {
      code: 'Viewer(h, { onEmit: { RequestedClose: () => PageMessage.RequestedCloseViewer(), Showed: () => PageMessage.ShowedStage() } });',
      errors: [
        {
          data: {
            child: 'Viewer',
            tag: 'ShowedStage',
          },
          messageId: 'inconsistentChild',
        },
      ],
    },
    {
      code: 'const EVENTS = { Picked: () => { return PageMessage.ChoseSelect(); } } satisfies View.Child.EmitHandlers<Events, Message>;',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
    },
    {
      code: 'Sheet(h, { onClose: PageMessage.ClosedSettings() });',
      errors: [
        {
          data: {
            tag: 'ClosedSettings',
          },
          messageId: 'closeNotRequested',
        },
      ],
    },
    {
      code: 'Sheet(h, { onClose: PageMessage.RequestedClose() });',
      errors: [
        {
          messageId: 'closeNotRequested',
        },
      ],
    },
  ],
  valid: [
    'Viewer(h, { onEmit: { RequestedClose: () => { return PageMessage.RequestedCloseViewer(); }, Showed: ({ index }) => PageMessage.ShowedViewer({ index }) } });',
    'Viewer(h, { onEmit: { DeletedImage: Function.constUndefined, Added: () => { return onAdded; } } });',
    'const EVENTS = { Picked: () => { return PageMessage.PickedSelectChoice(); } } satisfies View.Child.EmitHandlers<Events, Message>;',
    'const EVENTS = { Picked: () => { return PageMessage.Chose(); } };',
    'Sheet(h, { onClose: PageMessage.RequestedCloseSettings() });',
    'Sheet(h, { onClose: options.onClose });',
    'Viewer(h, { onEmit: { Showed: () => record.Showed() } });',
  ],
});
