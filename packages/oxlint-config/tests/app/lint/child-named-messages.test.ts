import { childNamedMessages } from '#src/app/lint/child-named-messages.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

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
    {
      code: 'Select(h, { onEmit: { RequestedOpen: () => PageMessage.RequestedOpenSelect(), Picked: () => PageMessage.PickedChoice() } });',
      errors: [
        {
          data: {
            child: 'Select',
            tag: 'PickedChoice',
          },
          messageId: 'inconsistentChild',
        },
      ],
    },
    {
      code: 'Select(h, { onEmit: { Picked: () => PageMessage.PickedSelectChoice(), RequestedClose: () => PageMessage.RequestedCloseMenu() } });',
      errors: [
        {
          data: {
            child: 'SelectChoice',
            tag: 'RequestedCloseMenu',
          },
          messageId: 'inconsistentChild',
        },
      ],
    },
  ],
  valid: [
    'Select(h, { onEmit: { RequestedOpen: () => PageMessage.RequestedOpenSelect(), RequestedClose: () => PageMessage.RequestedCloseSelect(), Picked: () => PageMessage.PickedSelectChoice() } });',
    'Select(h, { onEmit: { Picked: () => PageMessage.PickedSelectChoice(), RequestedOpen: () => PageMessage.RequestedOpenSelect(), RequestedClose: () => PageMessage.RequestedCloseSelect() } });',
    'Viewer(h, { onEmit: { RequestedClose: () => { return PageMessage.RequestedCloseViewer(); }, Showed: ({ index }) => PageMessage.ShowedViewer({ index }) } });',
    'Viewer(h, { onEmit: { DeletedImage: Function.constUndefined, Added: () => { return onAdded; } } });',
    'const EVENTS = { Picked: () => { return PageMessage.PickedSelectChoice(); } } satisfies View.Child.EmitHandlers<Events, Message>;',
    'const EVENTS = { Picked: () => { return PageMessage.Chose(); } };',
    'Sheet(h, { onClose: PageMessage.RequestedCloseSettings() });',
    'Sheet(h, { onClose: options.onClose });',
    'Viewer(h, { onEmit: { Showed: () => record.Showed() } });',
  ],
});
