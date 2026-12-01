import { noPropCopyInInit } from '#src/app/lint/no-prop-copy-in-init.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'propCopy',
};

ruleTester.run('studio/no-prop-copy-in-init', noPropCopyInInit, {
  invalid: [
    {
      code: 'const tools = { init: ($) => { return { name: $.props.collection.name }; } };',
      errors: [ERROR],
      name: 'a Model field read from a prop',
    },
    {
      code: 'const tools = { init: ($) => ({ notes: Option.match($.props.favorite, { onNone: () => "", onSome: (favorite) => favorite.notes }) }) };',
      errors: [ERROR],
      name: 'a Model field derived from a prop',
    },
    {
      code: 'const tools = { init(context) { return { name: context.props.name }; } };',
      errors: [ERROR],
      name: 'a method named init with another parameter name',
    },
  ],
  valid: [
    'const tools = { init: ($) => ({ name: $.props.initialName }) };',
    'const tools = { init: ($) => ({ isOpen: false }) };',
    'const tools = { init: ($) => ({ ...$.props, failed: false }) };',
    'const tools = { view: ($) => $.props.collection.name };',
    'const tools = { init: ($) => ({ name: other.props.name }) };',
    'const tools = { init: () => ({ name: props.name }) };',
  ],
});
