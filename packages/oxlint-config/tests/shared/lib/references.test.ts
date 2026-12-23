import { Array, Function, Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { globalReferences, packageAndGlobalReferences, packageReferences, referencePath } from '#src/shared/lib/references.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The text a resolved path reports, `none` when there is none.
 */
const shown = (path: Option.Option<string>): string => {
  return Option.getOrElse(path, Function.constant('none'));
};

/**
 * A rule that reports the path each argument of a `probe(…)` call resolves to against the `effect` and `vitest`
 * packages, against those packages and the globals together, and against the globals alone.
 */
const reportsPaths = defineRule({
  create: (context) => {
    const packages = packageReferences(context.sourceCode, 'effect', 'vitest');
    const both = packageAndGlobalReferences(context.sourceCode, 'effect', 'vitest');
    const globals = globalReferences(context.sourceCode);

    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'probe') {
          return;
        }

        Array.forEach(node.arguments, (argument) => {
          context.report({
            data: {
              both: shown(referencePath(both, argument)),
              global: shown(referencePath(globals, argument)),
              path: shown(referencePath(packages, argument)),
            },
            messageId: 'path',
            node: argument,
          });
        });
      },
    };
  },
  meta: {
    messages: {
      path: '{{path}} | {{both}} | {{global}}',
    },
    type: 'suggestion',
  },
});

/**
 * The diagnostic of one probed argument, with the path it resolves to against the packages, against the packages and
 * the globals, and against the globals.
 */
const resolved = (path: string, both: string, global: string) => {
  return {
    message: `${path} | ${both} | ${global}`,
  };
};

ruleTester.run('references referencePath', reportsPaths, {
  invalid: [
    {
      code: "import { Effect as Fx } from 'effect'; probe(Fx.promise);",
      errors: [resolved('Effect.promise', 'Effect.promise', 'none')],
      name: 'an aliased import',
    },
    {
      code: "import { runPromise as run } from 'effect/Effect'; probe(run);",
      errors: [resolved('Effect.runPromise', 'Effect.runPromise', 'none')],
      name: 'an aliased import of a subpath',
    },
    {
      code: "import * as E from 'effect/Effect'; probe(E.promise);",
      errors: [resolved('Effect.promise', 'Effect.promise', 'none')],
      name: 'a namespace import of a subpath',
    },
    {
      code: "import * as effect from 'effect'; probe(effect.Effect.promise);",
      errors: [resolved('Effect.promise', 'Effect.promise', 'none')],
      name: 'a namespace import of the package',
    },
    {
      code: "import * as V from 'vitest'; probe(V.vi.fn);",
      errors: [resolved('vi.fn', 'vi.fn', 'none')],
      name: 'a namespace import of another of the packages',
    },
    {
      code: "import { Effect } from 'effect'; probe((Effect as typeof Effect).runSync);",
      errors: [resolved('Effect.runSync', 'Effect.runSync', 'none')],
      name: 'an owner wrapped in `as`',
    },
    {
      code: "import { Effect } from 'effect'; probe((Effect satisfies object).runSync);",
      errors: [resolved('Effect.runSync', 'Effect.runSync', 'none')],
      name: 'an owner wrapped in `satisfies`',
    },
    {
      code: "import { Effect } from 'effect'; probe(Effect!.runSync!);",
      errors: [resolved('Effect.runSync', 'Effect.runSync', 'none')],
      name: 'an owner and a member wrapped in `!`',
    },
    {
      code: "import { Effect } from 'effect'; probe((<typeof Effect>Effect).runSync);",
      errors: [resolved('Effect.runSync', 'Effect.runSync', 'none')],
      name: 'an owner wrapped in a `<T>x` assertion',
    },
    {
      code: "import { Effect } from 'effect'; probe(((Effect)).runSync);",
      errors: [resolved('Effect.runSync', 'Effect.runSync', 'none')],
      name: 'an owner in parentheses',
    },
    {
      code: "import { Effect } from 'effect'; probe(Effect?.runSync);",
      errors: [resolved('Effect.runSync', 'Effect.runSync', 'none')],
      name: 'an optional member',
    },
    {
      code: 'probe(globalThis.Reflect.get);',
      errors: [resolved('none', 'Reflect.get', 'Reflect.get')],
      name: 'a global read from `globalThis`',
    },
    {
      code: 'probe(window.URL);',
      errors: [resolved('none', 'URL', 'URL')],
      name: 'a global read from `window`',
    },
    {
      code: 'probe(self.location);',
      errors: [resolved('none', 'location', 'location')],
      name: 'a global read from `self`',
    },
    {
      code: 'probe(Reflect.get, window);',
      errors: [resolved('none', 'Reflect.get', 'Reflect.get'), resolved('none', 'window', 'window')],
      name: 'an undeclared global and a bare global owner',
    },
    {
      code: "import { Array, Boolean, String } from 'effect'; probe(String.String, String.String.raw, Array.Array.from, Boolean.Boolean);",
      errors: [resolved('none', 'String', 'String'), resolved('none', 'String.raw', 'String.raw'), resolved('none', 'Array.from', 'Array.from'), resolved('none', 'Boolean', 'Boolean')],
      name: 'a global constructor, as the module of Effect that shadows it exports it',
    },
    {
      code: "import { BigInt, Number, RegExp } from 'effect'; probe(BigInt.BigInt, Number.Number.parseInt, RegExp.RegExp);",
      errors: [resolved('none', 'BigInt', 'BigInt'), resolved('none', 'Number.parseInt', 'Number.parseInt'), resolved('none', 'RegExp', 'RegExp')],
      name: 'the other constructors that modules of Effect export',
    },
    {
      code: "import { String as Text } from 'effect'; import * as Str from 'effect/String'; probe(Text.String.raw, Str.String.raw);",
      errors: [resolved('none', 'String.raw', 'String.raw'), resolved('none', 'String.raw', 'String.raw')],
      name: 'an exported constructor under an alias of its module',
    },
    {
      code: "import { String as Text } from 'effect/String'; probe(Text.raw);",
      errors: [resolved('none', 'String.raw', 'String.raw')],
      name: 'an exported constructor imported by its name',
    },
    {
      code: "import { Equivalence, Order } from 'effect'; probe(Equivalence.String, Order.Number);",
      errors: [resolved('Equivalence.String', 'Equivalence.String', 'none'), resolved('Order.Number', 'Order.Number', 'none')],
      name: 'an export of another module that has the name of a constructor',
    },
    {
      code: 'probe(Owner.member);',
      errors: [resolved('none', 'Owner.member', 'Owner.member')],
      name: 'an undeclared owner that is no global of the language',
    },
  ],
  valid: [],
});

ruleTester.run('references referencePath none', reportsPaths, {
  invalid: [
    {
      code: "import { Effect } from 'other'; probe(Effect.promise);",
      errors: [resolved('none', 'none', 'none')],
      name: 'an import of another package',
    },
    {
      code: "import { String } from 'other'; probe(String.String);",
      errors: [resolved('none', 'none', 'none')],
      name: 'a member of another package named as a constructor',
    },
    {
      code: "import type { Effect } from 'effect'; probe(Effect.promise);",
      errors: [resolved('none', 'none', 'none')],
      name: 'a type import',
    },
    {
      code: 'const read = (Effect) => { return probe(Effect.promise); };',
      errors: [resolved('none', 'none', 'none')],
      name: 'a parameter that shadows the name',
    },
    {
      code: 'const Reflect = { get: () => 1 }; probe(Reflect.get);',
      errors: [resolved('none', 'none', 'none')],
      name: 'a const of a value that is no reference',
    },
    {
      code: "import { Effect } from 'effect'; let Fx = Effect; probe(Fx.promise);",
      errors: [resolved('none', 'none', 'none')],
      name: 'a let alias',
    },
    {
      code: `import { Effect } from 'effect'; probe(Effect[name], Effect[\`\${name}\`]);`,
      errors: [resolved('none', 'none', 'none'), resolved('none', 'none', 'none')],
      name: 'a computed member',
    },
    {
      code: "import { Effect } from 'effect'; const { [name]: run, ...rest } = Effect; probe(run, rest);",
      errors: [resolved('none', 'none', 'none'), resolved('none', 'none', 'none')],
      name: 'a computed destructuring key and a rest element',
    },
    {
      code: "import { Effect } from 'effect'; probe(Effect.fn('name'));",
      errors: [resolved('none', 'none', 'none')],
      name: 'a call',
    },
    {
      code: 'const a = b; const b = a; probe(a);',
      errors: [resolved('none', 'none', 'none')],
      name: 'a cycle of aliases',
    },
  ],
  valid: [],
});
