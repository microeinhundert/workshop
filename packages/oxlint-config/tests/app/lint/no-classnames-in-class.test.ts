import { noClassnamesInClass } from '#src/app/lint/no-classnames-in-class.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'classNamesInClass',
};

ruleTester.run('studio/no-classnames-in-class', noClassnamesInClass, {
  invalid: [
    {
      code: "import { Html } from '@effect/ui/html';\nconst chip = element.class(Html.classNames(styles.chip, styles[tone]));",
      errors: [ERROR],
      name: 'the tokens joined by Html.classNames inside .class',
    },
    {
      code: "import { Html as H } from '@effect/ui/html';\nconst dot = h.span.class(H.classNames(styles.dot));",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import { Html } from '@effect/ui/html';\nconst chip = element['class'](Html.classNames(styles.chip) as string);",
      errors: [ERROR],
      name: 'a string key and a type assertion',
    },
    {
      code: "import { Html } from '@effect/ui/html';\nconst chip = element.class(styles.chip, Html.classNames(styles.tone));",
      errors: [ERROR],
      name: 'the joined tokens as a later argument',
    },
    {
      code: "import * as html from '@effect/ui/html';\nconst chip = element.class(html.Html.classNames(styles.chip));",
      errors: [ERROR],
      name: 'a namespace import of the package',
    },
    {
      code: "import * as Html from '@effect/ui/html/Html';\nconst chip = element.class(Html.classNames(styles.chip));",
      errors: [ERROR],
      name: 'a namespace import of the Html module',
    },
    {
      code: "import { classNames } from '@effect/ui/html/Html';\nconst chip = element.class(classNames(styles.chip));",
      errors: [ERROR],
      name: 'classNames imported from the Html module',
    },
    {
      code: "import { Html } from '@effect/ui/html';\nconst { classNames } = Html;\nconst chip = element.class(classNames(styles.chip));",
      errors: [ERROR],
      name: 'classNames destructured from Html',
    },
    {
      code: "import { Html } from '@effect/ui/html';\nconst cn = Html.classNames;\nconst chip = element.class(cn(styles.chip));",
      errors: [ERROR],
      name: 'classNames aliased by a const',
    },
  ],
  valid: [
    "import { Html } from '@effect/ui/html';\nconst chip = element.class(styles.chip, styles[tone]);",
    "import { Html } from '@effect/ui/html';\nconst look = { class: Html.classNames(styles.button, styles.wide) };",
    "import { Html } from '@effect/ui/html';\nconst name = Html.classNames(styles.button);",
    "import { Html } from 'other';\nconst chip = element.class(Html.classNames(styles.chip));",
    "import { Html } from '@effect/ui/html';\nconst chip = element.attr(Html.classNames(styles.chip));",
    "import { Html } from '@effect/ui/html';\nconst chip = element.class(Html.other(styles.chip));",
    "import { Html } from '@effect/ui/html';\nconst chip = element.class();",
    "import { Html } from '@effect/ui/html';\nconst chip = element.class(join(Html.classNames(styles.chip)));",
    "import { Html } from '@effect/ui/html';\nconst chip = element[name](Html.classNames(styles.chip));",
  ],
});
