import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { preferStudioSelect } from '#src/app/lint/prefer-studio-select.ts';

/**
 * The diagnostic each native `h.select` reports.
 */
const ERROR = {
  messageId: 'nativeSelect',
};

ruleTester.run('studio/prefer-studio-select', preferStudioSelect, {
  invalid: [
    {
      code: 'const view = (h) => h.select;',
      errors: [ERROR],
      name: 'the bare builder',
    },
    {
      code: 'const view = (h) => h.select.attrs({ name: "country" });',
      errors: [ERROR],
      name: 'a chained builder',
    },
    {
      code: 'const view = (h, field) => field.control(h.select).value(current);',
      errors: [ERROR],
      name: 'the control of a field',
    },
    {
      code: 'const view = (html) => html.select.attrs({ name: "country" });',
      errors: [ERROR],
      name: 'a builder named otherwise',
    },
    {
      code: 'const view = (html, field) => field.control(html.select).value(current);',
      errors: [ERROR],
      name: 'the control of a field on a builder named otherwise',
    },
  ],
  valid: [
    {
      code: 'const view = (h) => Select(h, { onClose, onOpen, onPick, props });',
      name: 'the Studio select',
    },
    {
      code: 'const view = (h) => h.input;',
      name: 'another builder',
    },
    {
      code: 'const choose = (input) => input.select();',
      name: 'the select method of an input element',
    },
    {
      code: 'const view = (html) => html.input;',
      name: 'another tag of a builder named otherwise',
    },
  ],
});
