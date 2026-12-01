import { preferKitForm } from '#src/app/lint/prefer-kit-form.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each bare `h.form` reports.
 */
const ERROR = {
  messageId: 'bareForm',
};

ruleTester.run('studio/prefer-kit-form', preferKitForm, {
  invalid: [
    {
      code: 'const view = (h) => h.form;',
      errors: [ERROR],
      name: 'the bare builder',
    },
    {
      code: 'const view = (h) => h.form.attrs({ method: "post" });',
      errors: [ERROR],
      name: 'a chained builder',
    },
    {
      code: 'const view = (h) => h.form(h.input);',
      errors: [ERROR],
      name: 'a called builder',
    },
    {
      code: 'const view = (h) => other.root(1, h.form);',
      errors: [ERROR],
      name: 'a builder that is not the first argument of root',
    },
    {
      code: 'const view = (h) => form.root(h.div.children(h.form.class("inner")));',
      errors: [ERROR],
      name: 'a styled builder inside another element handed to root',
    },
    {
      code: 'const view = (html) => html.form.attrs({ method: "post" });',
      errors: [ERROR],
      name: 'a chained builder named otherwise',
    },
    {
      code: 'const view = (html) => html.form(html.input);',
      errors: [ERROR],
      name: 'a called builder named otherwise',
    },
  ],
  valid: [
    {
      code: 'const view = (html) => form.root(html.form.class("signup"));',
      name: 'a styled builder named otherwise handed to the kit root part',
    },
    {
      code: 'const submit = (input) => input.form.submit();',
      name: 'the submit method of the form of an input element',
    },
    {
      code: 'const view = (h) => form.root(h.form);',
      name: 'the kit root part',
    },
    {
      code: 'const view = (h) => form.root(h.form).attrs({ method: "post" });',
      name: 'the kit root part with a chain',
    },
    {
      code: 'const view = (h) => form.root(h.form.class("signup"));',
      name: 'a styled builder handed to the kit root part',
    },
    {
      code: 'const owner = (input) => input.form;',
      name: 'the form of an input element',
    },
    {
      code: 'const all = document.forms;',
      name: 'the forms of a document',
    },
  ],
});
