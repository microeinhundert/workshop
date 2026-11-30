import { viewFunctionOptions } from '#src/app/lint/view-function-options.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The module every case is checked in: a view component's own file.
 */
const FILENAME = 'src/ui/connection-card/connection-card.ts';

ruleTester.run('studio/view-function-options', viewFunctionOptions, {
  invalid: [
    {
      code: 'const disconnectRowOf = (h, view: ConnectionView, onDisconnect: Msg) => { return []; };',
      errors: [
        {
          data: {
            name: 'disconnectRowOf',
          },
          messageId: 'notOptions',
        },
        {
          data: {
            name: 'disconnectRowOf',
          },
          messageId: 'positional',
        },
      ],
      filename: FILENAME,
    },
    {
      code: 'function imageActions(h, model: Model) { return { favorite: h.button }; }',
      errors: [
        {
          data: {
            name: 'imageActions',
          },
          messageId: 'notOptions',
        },
      ],
      filename: FILENAME,
    },
    {
      code: 'export const ConnectionCard = (h, props: ConnectionCardProps, onPress: Msg) => { return h.div; };',
      errors: [
        {
          data: {
            name: 'ConnectionCard',
          },
          messageId: 'notOptions',
        },
        {
          data: {
            name: 'ConnectionCard',
          },
          messageId: 'positional',
        },
      ],
      filename: FILENAME,
    },
    {
      code: 'const ConnectionCardTop = (h, options: ConnectionCardProps) => { return h.div; };',
      errors: [
        {
          data: {
            name: 'ConnectionCardTop',
          },
          messageId: 'notOptions',
        },
      ],
      filename: FILENAME,
    },
    {
      code: 'function ConnectionCard(h, { props }: ConnectionCardOptions) { return h.div; }',
      errors: [
        {
          data: {
            name: 'ConnectionCard',
          },
          messageId: 'notOptions',
        },
      ],
      filename: FILENAME,
    },
    {
      code: 'interface ConnectionCardOptions { readonly label: string; readonly props: ConnectionCardProps; }\nexport const ConnectionCard = (h, options: ConnectionCardOptions) => { return h.div; };',
      errors: [
        {
          data: {
            name: 'label',
            type: 'ConnectionCardOptions',
          },
          messageId: 'foreignMember',
        },
      ],
      filename: FILENAME,
    },
    {
      code: 'interface CardBase { readonly label: string; readonly props: ConnectionCardProps; }\ninterface ConnectionCardOptions extends CardBase { readonly onPress: Msg; }\nexport const ConnectionCard = (h, options: ConnectionCardOptions) => { return h.div; };',
      errors: [
        {
          data: {
            name: 'label',
            type: 'ConnectionCardOptions',
          },
          messageId: 'foreignMember',
        },
      ],
      filename: FILENAME,
      name: 'a member inherited from an interface of the module',
    },
    {
      code: 'interface ConnectionCardOptions { readonly opener: string; readonly props: ConnectionCardProps; }\nexport const ConnectionCard = (h, options: ConnectionCardOptions) => { return h.div; };',
      errors: [
        {
          message:
            '`opener` of `ConnectionCardOptions` is neither a kit option (`props`, `element`, `key`, `on…`, `parts`) nor content. Put data the view shows inside `props`, and a message the view sends in an `on…` option; do not add another top-level option.',
        },
      ],
      filename: FILENAME,
      name: 'the message names props for data and on… for messages',
    },
    {
      code: 'export const ConnectionCard = (h, options: ConnectionCardOptions) => { const row = (h, label: string, onPress: Msg) => { return h.div; }; return row(h, options.props.label, options.onPress); };',
      errors: [
        {
          messageId: 'notOptions',
        },
        {
          messageId: 'positional',
        },
      ],
      filename: FILENAME,
      name: 'a view function nested in another',
    },
  ],
  valid: [
    {
      code: 'interface CardBase { readonly props: ConnectionCardProps; }\ninterface ConnectionCardOptions extends CardBase, Other { readonly onPress: Msg; }\nexport const ConnectionCard = (h, options: ConnectionCardOptions) => { return h.div; };',
      filename: FILENAME,
    },
    {
      code: 'interface LoopOptions extends LoopOptions { readonly props: Props; }\nexport const Loop = (h, options: LoopOptions) => { return h.div; };',
      filename: FILENAME,
    },
    {
      code: 'export const App = Html.component({ view: (h, model) => { return h.div; } });',
      filename: FILENAME,
    },
    {
      code: 'interface DisconnectRowOfOptions { readonly onDisconnect: Msg; readonly props: ConnectionView; }\nconst disconnectRowOf = (h, options: DisconnectRowOfOptions) => { return []; };',
      filename: FILENAME,
    },
    {
      code: 'const chevron = (h) => { return [h.span]; };',
      filename: FILENAME,
    },
    {
      code: 'const shownAt = (index: number, label: string) => { return label; };',
      filename: FILENAME,
    },
    {
      code: 'export const ConnectionCard = (h) => { return h.div; };',
      filename: FILENAME,
    },
    {
      code: `export interface ConnectionCardOptions<Msg, Content extends View.Children<Msg>> {
          readonly action: Content;
          readonly element: View.Children<Msg>;
          readonly footer: (stack: Stack) => Content;
          readonly key: string;
          readonly onEmit: Msg;
          readonly onPress: Msg;
          readonly parts: Parts;
          readonly props: ConnectionCardProps;
        }
        export const ConnectionCard = (h, options: ConnectionCardOptions<Msg, Content>) => { return h.div; };`,
      filename: FILENAME,
    },
    {
      code: 'export const ConnectionCard = (h, options: ConnectionCardOptions = DEFAULT_OPTIONS) => { return h.div; };',
      filename: FILENAME,
    },
    {
      code: 'import type { ButtonOptions } from "./button.ts";\nexport const ConnectionCard = (h, options: ButtonOptions) => { return h.div; };',
      filename: FILENAME,
    },
    {
      code: 'export const connectionCardProps = (result, start, enter) => { return { result, start, enter }; };',
      filename: FILENAME,
    },
  ],
});
