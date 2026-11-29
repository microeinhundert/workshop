import { Function, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { globalReferences, packageReferences, referencePath, typeReferences } from '#src/shared/lib/references.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The text a resolved path reports, `none` when there is none.
 */
const shown = (path: Option.Option<string>): string => {
  return Option.getOrElse(path, Function.constant('none'));
};

/**
 * A rule that reports the path the name of each type reference resolves to against the `effect` package, as a value
 * reference and as a type reference, and against the globals as a type reference.
 */
const reportsTypePaths = defineRule({
  create: (context) => {
    const packages = packageReferences(context.sourceCode, 'effect');
    const globals = globalReferences(context.sourceCode);

    return {
      TSTypeReference: (node) => {
        context.report({
          data: {
            global: shown(referencePath(typeReferences(globals), node.typeName)),
            types: shown(referencePath(typeReferences(packages), node.typeName)),
            values: shown(referencePath(packages, node.typeName)),
          },
          messageId: 'path',
          node,
        });
      },
    };
  },
  meta: {
    messages: {
      path: '{{values}} | {{types}} | {{global}}',
    },
    type: 'suggestion',
  },
});

/**
 * The diagnostic of one type reference, with the path its name resolves to as a value reference, as a type reference and
 * against the globals.
 */
const typed = (values: string, types: string, global: string) => {
  return {
    message: `${values} | ${types} | ${global}`,
  };
};

ruleTester.run('references referencePath of type names', reportsTypePaths, {
  invalid: [
    {
      code: "import type { ReadonlyRecord } from 'effect/Record'; type A = ReadonlyRecord<string, number>;",
      errors: [typed('none', 'Record.ReadonlyRecord', 'none')],
      name: 'a type-only import counts for type references only',
    },
    {
      code: "import type { Record as Rec } from 'effect'; type A = Rec.ReadonlyRecord<string, number>;",
      errors: [typed('none', 'Record.ReadonlyRecord', 'none')],
      name: 'a qualified name reads as a member of the type-only import',
    },
    {
      code: "import { Record } from 'effect'; type A = Record.ReadonlyRecord<string, number>;",
      errors: [typed('Record.ReadonlyRecord', 'Record.ReadonlyRecord', 'none')],
      name: 'a value import counts for both',
    },
    {
      code: 'type A = globalThis.Record<string, number>;',
      errors: [typed('none', 'none', 'Record')],
      name: 'a global read through a global owner',
    },
    {
      code: 'type Record = { key: string }; type A = Record;',
      errors: [typed('none', 'none', 'none')],
      name: 'a local declaration shadows the global',
    },
  ],
  valid: [],
});
