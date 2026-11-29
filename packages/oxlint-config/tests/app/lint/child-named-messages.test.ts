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
    {
      code: 'const handlers = { Showed: () => PageMessage.Showed() };\nViewer(h, { onEmit: handlers });',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'an emit map bound to a local const',
    },
    {
      code: 'const handlers: View.Child.EmitHandlers<Events, Message> = { Showed: () => PageMessage.Showed() };',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'an emit map bound to an annotated const',
    },
    {
      code: 'const handlers = { Showed: () => PageMessage.Showed() } as View.Child.EmitHandlers<Events, Message>;',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'an emit map cast with as',
    },
    {
      code: 'const handlers = { Showed: () => PageMessage.Showed() } as const;\nViewer(h, { onEmit: handlers });',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'a wrapped emit map read as onEmit',
    },
    {
      code: 'Viewer(h, { onEmit: { Showed: ({ index }) => (index > 0 ? PageMessage.ShowedViewer() : PageMessage.Showed()) } });',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'a ternary handler body',
    },
    {
      code: 'Viewer(h, { onEmit: { Showed: ({ index }) => { return index > 0 ? PageMessage.Showed() : PageMessage.ShowedViewer(); } } });',
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'a returned ternary',
    },
    {
      code: "import { PageMessage as Page } from './page-message.ts';\nViewer(h, { onEmit: { Showed: () => Page.Showed() } });",
      errors: [
        {
          messageId: 'unnamedChild',
        },
      ],
      name: 'messages imported under another name',
    },
    {
      code: 'Sheet(h, { onClose: open ? PageMessage.ClosedSettings() : PageMessage.RequestedCloseSettings() });',
      errors: [
        {
          data: {
            tag: 'ClosedSettings',
          },
          messageId: 'closeNotRequested',
        },
      ],
      name: 'a ternary close message',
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
    'const handlers = { Showed: () => PageMessage.Showed() };\nconst shown = handlers.Showed();',
    "import { record as Page } from './page-record.ts';\nViewer(h, { onEmit: { Showed: () => Page.Showed() } });",
    'Viewer(h, { onEmit: { Showed: ({ index }) => (index > 0 ? PageMessage.ShowedViewer() : PageMessage.ShowedViewerAgain()) } });',
  ],
});
