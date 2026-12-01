import { preferControlledFormValue } from '#src/app/lint/prefer-controlled-form-value.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each attribute that writes controlled state reports.
 */
const ERROR = {
  messageId: 'attributeForControlledState',
};

ruleTester.run('studio/prefer-controlled-form-value', preferControlledFormValue, {
  invalid: [
    {
      code: "const view = (h, field) => field.control(h.input).attr('value', draft).on('input', typed);",
      errors: [ERROR],
      name: 'a value attribute on a control drawn through a part',
    },
    {
      code: "const view = (h) => h.input.attr('value', query).on('input', typed).class(styles.control);",
      errors: [ERROR],
      name: 'a value attribute on an input',
    },
    {
      code: "const view = (h) => h.input.class(styles.box).attr('checked', 'checked');",
      errors: [ERROR],
      name: 'a checked attribute after other builder steps',
    },
    {
      code: "const view = (h) => h.textarea.attrs({ name: field, value: text }).on('input', typed);",
      errors: [ERROR],
      name: 'a value property of attrs on a textarea',
    },
    {
      code: "const view = (h) => h.select.attrs({ 'value': current, checked: true });",
      errors: [ERROR, ERROR],
      name: 'string-keyed and plain properties on a select',
    },
    {
      code: "const view = (h) => h.option.attr('selected', 'selected').children('A');",
      errors: [ERROR],
      name: 'a selected attribute on an option',
    },
    {
      code: "const view = (h) => h.label.children(h.input.attr(`value`, query).on('input', typed));",
      errors: [ERROR],
      name: 'a control nested in another element',
    },
  ],
  valid: [
    {
      code: "const view = (h) => h.input.attr('value', initialName).attr('name', 'name');",
      name: 'an input without an input handler, whose value attribute is the initial value the form reads on submit',
    },
    {
      code: 'const view = (h) => h.textarea.attrs({ name: field, value: initialText });',
      name: 'a textarea without an input handler',
    },
    {
      code: 'const view = (h) => h.input.value(query).checked(on).class(styles.control);',
      name: 'the controlled methods',
    },
    {
      code: "const view = (h) => h.input.attr('name', 'q').attrs({ type: 'text', placeholder: 'Search' });",
      name: 'other attributes of an input',
    },
    {
      code: "const view = (h) => h.div.attr('value', 'x').attrs({ checked: true });",
      name: 'value on an element that is not a form control',
    },
    {
      code: "const view = (h) => h.option.attr('value', 'a').attrs({ label: 'A' });",
      name: 'a value attribute on an option, which names what it submits',
    },
    {
      code: "const view = (h) => h.label.attr('value', 'x').children(h.input.value(query));",
      name: 'a control only as a child of an element with the attribute',
    },
    {
      code: "const view = (h) => h.input.attr(name, 'x').attrs({ [key]: 'x' });",
      name: 'dynamic attribute names',
    },
    {
      code: "const view = (h) => input.attr('value', 'x');",
      name: 'a chain that does not start at a member of a builder',
    },
  ],
});
