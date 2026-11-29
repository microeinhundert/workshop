import { ruleTester } from '#src/rule-tester.ts';
import { viewFunctionOptions } from '#src/rules/view-function-options.ts';

/**
 * The module every case is checked in: a view component's own file.
 */
const FILENAME = 'src/ui/connection-card/connection-card.ts';

ruleTester.run('studio/view-function-options', viewFunctionOptions, {
  invalid: [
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
  ],
  valid: [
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
