import { noForbiddenTermInSymbolNames } from '#src/app/lint/no-shape-in-symbol-names.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'forbiddenSymbolName',
};

ruleTester.run('studio/no-shape-in-symbol-names', noForbiddenTermInSymbolNames, {
  invalid: [
    {
      code: 'const shape = 1;',
      errors: [ERROR],
    },
    {
      code: 'function shapeOf() {}',
      errors: [ERROR],
    },
    {
      code: 'type PayloadShape = { id: string };',
      errors: [ERROR],
    },
    {
      code: 'type Payload = { shape: string };',
      errors: [ERROR],
    },
    {
      code: "declare const owner: External; const shape = 'field'; const value = owner[shape];",
      errors: 2,
    },
    {
      code: "import { shape } from 'schema';",
      errors: [ERROR],
      name: 'an import that keeps the foreign name',
    },
    {
      code: "import { fields as shape } from 'schema';",
      errors: [ERROR],
      name: 'an import renamed to the term',
    },
    {
      code: 'declare const schema: ExternalSchema; const { shape } = schema;',
      errors: [ERROR],
      name: 'a shorthand destructuring that binds the term',
    },
    {
      code: 'declare const schema: ExternalSchema; const { fields: shape } = schema;',
      errors: [ERROR],
      name: 'a destructuring renamed to the term',
    },
    {
      code: 'const build = (options) => options; const value = build({ shape: 1 });',
      errors: [ERROR],
      name: 'an option key of a local function',
    },
    {
      code: 'const value = { shape: 1 };',
      errors: [ERROR],
      name: 'a key of an object literal this module owns',
    },
  ],
  valid: [
    'declare const schema: ExternalSchema; const field = schema.shape.id;',
    'declare const outer: External; const value = outer.inner.shape;',
    "declare const schema: ExternalSchema; schema.shape.id.parse('x');",
    'const owner = { id: 1 }; const value = owner.id;',
    "import { shape as fields } from 'schema';",
    'declare const schema: ExternalSchema; const { shape: fields } = schema;',
    'declare const schema: ExternalSchema; const read = ({ shape: fields }) => fields; read(schema);',
    "import type * as Schema from 'schema'; type Fields = Schema.shape;",
    'type Fields = typeof schema.shape;',
    "import { z } from 'zod'; const fields = z.object({ shape: z.string() });",
    "import Ajv from 'ajv'; const validator = new Ajv({ shape: true });",
    'const fields = configure({ shape: true });',
  ],
});
