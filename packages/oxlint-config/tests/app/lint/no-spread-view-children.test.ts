import { noSpreadViewChildren } from '#src/app/lint/no-spread-view-children.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'spreadChildren',
};

ruleTester.run('studio/no-spread-view-children', noSpreadViewChildren, {
  invalid: [
    {
      code: 'const header = (h, options) => h.p.children(...(options.facts ?? []));',
      errors: [ERROR],
      name: 'a children option spread behind a fallback',
    },
    {
      code: 'const state = (h, options) => h.div.children(...(isOpen ? options.action : []));',
      errors: [ERROR],
      name: 'a children option spread from a branch of a ternary',
    },
    {
      code: 'const chip = (h, options) => h.button.children(...options.leading, words);',
      errors: [ERROR],
      name: 'a children option spread before other children',
    },
    {
      code: 'const chip = (h, props) => h.button.children(...props.items);',
      errors: [ERROR],
      name: 'a member of props spread alone',
    },
    {
      code: 'const chip = (h, options) => h.button.children(...options.icon, ...options.view);',
      errors: [ERROR, ERROR],
      name: 'two spread options',
    },
    {
      code: 'const chip = (h, options) => h.button.children(...(options.leading as Children));',
      errors: [ERROR],
      name: 'a spread option behind a type assertion',
    },
  ],
  valid: [
    'const chip = (h, options) => h.button.children(options.leading, words);',
    'const chip = (h, options) => h.button.children(...rows, words);',
    'const chip = (h, options) => h.button.children(...options.props.rows);',
    'const chip = (h, options) => h.button.children(...build(options.leading));',
    'const list = (options) => [...options.leading, words];',
    'const list = (options) => push(...options.leading);',
  ],
});
