import { oneComponentPerFile } from '#src/app/lint/one-component-per-file.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of each component after a module's first.
 */
const SECOND_ERROR = {
  messageId: 'secondComponent',
};

/**
 * The import of the HTML component constructor.
 */
const HTML = "import { Html } from '@effect/ui/html';\n";

ruleTester.run('studio/one-component-per-file', oneComponentPerFile, {
  invalid: [
    {
      code: `${HTML}export const Card = Html.component({ name: 'Card' }).make({ view });\nexport const Row = Html.component({ name: 'Row' }).make({ view });`,
      errors: [SECOND_ERROR],
    },
    {
      code: `${HTML}const Card = Html.component(definition).make(behaviour);\nconst Row = Html.component(definition).make(behaviour);\nconst Grid = Html.component(definition).make(behaviour);`,
      errors: [SECOND_ERROR, SECOND_ERROR],
    },
    {
      code: "import { Html as H } from '@effect/ui/html';\nconst Card = H.component(definition).make(behaviour);\nconst Row = H.component(definition).make(behaviour) as Component;",
      errors: [SECOND_ERROR],
    },
    {
      code: "import * as UiHtml from '@effect/ui/html';\nconst Card = UiHtml.Html.component(definition).make(behaviour);\nexport const Row = UiHtml.Html.component(definition).make(behaviour);",
      errors: [SECOND_ERROR],
    },
  ],
  valid: [
    `${HTML}export const Card = Html.component({ name: 'Card' }).make({ view });\nexport const CardRow = (h) => h.div;`,
    `${HTML}export const Card = Html.component(definition).make(behaviour);\nexport const hostOf = (props) => Html.component(definition).make(behaviour);`,
    'const Html = { component: (definition) => definition };\nconst Card = Html.component(definition);\nconst Row = Html.component(definition);',
  ],
});
