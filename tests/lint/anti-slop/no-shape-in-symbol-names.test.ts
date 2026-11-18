import { ruleTester } from '#tests/lint/rule-tester.ts';
import { noForbiddenTermInSymbolNamesRule } from '#tooling/lint/anti-slop/rules/no-shape-in-symbol-names.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'forbiddenSymbolName' };

ruleTester.run('anti-slop/no-shape-in-symbol-names', noForbiddenTermInSymbolNamesRule, {
  invalid: [
    { code: 'const shape = 1;', errors: [ERROR] },
    { code: 'function shapeOf() {}', errors: [ERROR] },
    { code: 'type PayloadShape = { id: string };', errors: [ERROR] },
    { code: 'type Payload = { shape: string };', errors: [ERROR] },
    {
      code: "declare const owner: External; const shape = 'field'; const value = owner[shape];",
      errors: 2,
    },
  ],
  valid: [
    'declare const schema: ExternalSchema; const field = schema.shape.id;',
    'declare const outer: External; const value = outer.inner.shape;',
    "declare const schema: ExternalSchema; schema.shape.id.parse('x');",
    'const owner = { id: 1 }; const value = owner.id;',
  ],
});
