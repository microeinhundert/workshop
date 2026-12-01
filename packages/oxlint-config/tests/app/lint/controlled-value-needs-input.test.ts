import { controlledValueNeedsInput } from '#src/app/lint/controlled-value-needs-input.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each controlled value without an `input` handler reports.
 */
const ERROR = {
  messageId: 'valueWithoutInputHandler',
};

ruleTester.run('studio/controlled-value-needs-input', controlledValueNeedsInput, {
  invalid: [
    {
      code: 'const view = (h) => h.input.value(query);',
      errors: [ERROR],
      name: 'a controlled value on an input without handlers',
    },
    {
      code: "const view = (h) => h.input.value(query).on('change', send);",
      errors: [ERROR],
      name: 'a change handler only',
    },
    {
      code: "const view = (h, field) => field.control(h.input).value(query).on('change', send);",
      errors: [ERROR],
      name: 'a control drawn through a part, with a change handler only',
    },
    {
      code: "const view = (h) => h.input.attrs({ type: 'range' }).value(level).on('change', released);",
      errors: [ERROR],
      name: 'a range input with a change handler only',
    },
    {
      code: 'const view = (h) => h.textarea.class(styles.area).value(text);',
      errors: [ERROR],
      name: 'a controlled value on a textarea',
    },
    {
      code: "const view = (h) => h.input.attr('type', 'text').value(query);",
      errors: [ERROR],
      name: 'a text type',
    },
    {
      code: "const view = (h) => h.label.children(h.input.value(query)).on('input', send);",
      errors: [ERROR],
      name: 'an input handler on the parent element only',
    },
  ],
  valid: [
    {
      code: 'const view = (html) => html.div(html.input).value(query);',
      name: 'a builder named otherwise handed a child of its own, which is no part',
    },
    {
      code: "const view = (h) => h.input.value(query).on('input', send);",
      name: 'an input handler after the value',
    },
    {
      code: "const view = (h) => h.input.on('input', send).class(styles.control).value(query);",
      name: 'an input handler before the value',
    },
    {
      code: 'const view = (h) => h.textarea.value(text).on(`input`, send);',
      name: 'an input handler on a textarea',
    },
    {
      code: "const view = (h) => h.input.attr('type', 'checkbox').checked(on).value('x');",
      name: 'a checkbox type by attr',
    },
    {
      code: "const view = (h) => h.input.attrs({ type: 'range' }).value(level).on('input', moved);",
      name: 'a range type with an input handler',
    },
    {
      code: "const view = (h, field) => field.control(h.input).value(query).on('input', typed);",
      name: 'a control drawn through a part, with an input handler',
    },
    {
      code: "const view = (h, field) => field.control(h.select).value(choice).on('change', picked);",
      name: 'a select drawn through a part',
    },
    {
      code: "const view = (h) => h.input.attr('type', 'hidden').value(token);",
      name: 'a hidden type',
    },
    {
      code: "const view = (h) => h.select.value(current).on('change', send);",
      name: 'a select with a change handler',
    },
    {
      code: 'const view = (h) => h.select.value(current);',
      name: 'a select without handlers',
    },
    {
      code: 'const view = (h) => h.input.class(styles.control);',
      name: 'an input without a controlled value',
    },
    {
      code: 'const view = (h) => h.div.value(query);',
      name: 'a value on an element that is not a text control',
    },
    {
      code: 'const view = (h) => input.value(query);',
      name: 'a chain that does not start at a member of a builder',
    },
  ],
});
