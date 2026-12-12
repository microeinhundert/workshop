import { noRenameAlias } from '#src/app/lint/no-rename-alias.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'renameAlias',
};

/**
 * The diagnostic of a renaming import that resolves no clash.
 */
const IMPORT_ERROR = {
  messageId: 'renameImport',
};

/**
 * The diagnostic of a constant bound to a member that its Effect module does not export.
 */
const MISSING_ERROR = {
  data: {
    member: 'minute',
    module: 'Duration',
  },
  messageId: 'missingExport',
};

ruleTester.run('house/no-rename-alias', noRenameAlias, {
  invalid: [
    {
      code: '/** Another name for Y. */ export type X = Y;',
      errors: [ERROR],
      name: 'a JSDoc without @deprecated does not excuse the alias',
    },
    {
      code: '// @deprecated Use Y.\nexport type X = Y;',
      errors: [ERROR],
      name: 'a line comment is not a JSDoc',
    },
    {
      code: "import { Effect as Fx } from 'effect'; Fx.void;",
      errors: [IMPORT_ERROR],
      name: 'an import renamed though nothing else is named Effect',
    },
    {
      code: "import { type ButtonProps as KitButtonProps } from '@effect/ui-kit'; let props: KitButtonProps;",
      errors: [IMPORT_ERROR],
      name: 'a type import renamed though nothing else is named ButtonProps',
    },
    {
      code: 'const X = Y;',
      errors: [ERROR],
      name: 'a constant bound to another identifier',
    },
    {
      code: 'export const X = Y.z.w;',
      errors: [ERROR],
      name: 'an exported constant bound to a member chain',
    },
    {
      code: 'const ALWAYS_LOW = Number.MAX_SAFE_INTEGER;',
      errors: [ERROR],
      name: 'a constant bound to a global numeric constant',
    },
    {
      code: 'type X = Y;',
      errors: [ERROR],
      name: 'a type alias of another type',
    },
    {
      code: 'export type X = Ns.Y;',
      errors: [ERROR],
      name: 'an exported type alias of a qualified type',
    },
    {
      code: "import styles from './x.module.css'; const X = other.control;",
      errors: [ERROR],
      name: 'a member of something other than the CSS module import',
    },
    {
      code: "import { Duration } from 'effect'; const ONE_MINUTE = Duration.minute;",
      errors: [MISSING_ERROR],
      name: 'a constant bound to a member that Effect does not export is one report naming the member, not a rename',
    },
    {
      code: "import * as D from 'effect/Duration'; export const ONE_MINUTE = D.minute;",
      errors: [MISSING_ERROR],
      name: 'the missing member through a subpath namespace import',
    },
    {
      code: "import { Duration } from 'effect'; const ONE_MINUTE = Duration.minutes;",
      errors: [
        {
          messageId: 'renameAlias',
        },
      ],
      name: 'a constant bound to a member that Effect exports is still a rename',
    },
    {
      code: "import { pipe } from 'effect'; export const piped = pipe.minute;",
      errors: [
        {
          messageId: 'renameAlias',
        },
      ],
      name: 'a member of a function Effect exports is never reported as missing from a module',
    },
  ],
  valid: [
    {
      code: '/** @deprecated Use Y. */ export type X = Y;',
      name: 'an exported type alias whose JSDoc carries @deprecated',
    },
    {
      code: '/**\n * Kept for one minor.\n *\n * @deprecated Use Y.\n */\nexport const X = Y;',
      name: 'an exported constant whose multi-line JSDoc carries @deprecated',
    },
    {
      code: '/** @deprecated Use Y. */ type X = Y;',
      name: 'a type alias that is not exported, with @deprecated',
    },
    {
      code: "import { void as run } from 'effect/sql/SqlSchema'; run;",
      name: 'an import of a keyword under a usable name',
    },
    {
      code: "import { test as base } from '@playwright/test'; export const test = base.extend({});",
      name: 'an import renamed because the module declares the original name',
    },
    {
      code: "import { Button as KitButton } from '@effect/ui-kit'; import { Button } from './button.ts'; KitButton(Button);",
      name: 'an import renamed because another import binds the original name',
    },
    {
      code: "import { it as inDocument, layer } from '@effect/vitest'; layer(L)('suite', (it) => { it.effect('x', f); }); inDocument.live('y', g);",
      name: 'an import renamed because a callback parameter takes the original name',
    },
    {
      code: "import { Effect } from 'effect'; Effect.void;",
      name: 'an import under its own name',
    },
    {
      code: "import styles from './x.module.css'; export const CONTROL = styles.control;",
      name: 'a class of a CSS module',
    },
    {
      code: 'function f() { const X = Y; type Z = W; return X; }',
      name: 'declarations inside a function',
    },
    {
      code: 'const X: Narrow = Y;',
      name: 'a constant that gives the value another type',
    },
    {
      code: 'const X = Y();',
      name: 'a call',
    },
    {
      code: 'const X = Y as Z;',
      name: 'an assertion',
    },
    {
      code: 'const X = Y[z];',
      name: 'a computed member',
    },
    {
      code: 'const X = 1;',
      name: 'a literal',
    },
    {
      code: 'type X<T> = Y;',
      name: 'a type alias with type parameters',
    },
    {
      code: 'type X = Y<string>;',
      name: 'a reference with type arguments',
    },
    {
      code: 'type X = Y | Z;',
      name: 'a union',
    },
    {
      code: 'let x = Y;',
      name: 'a variable that is not constant',
    },
  ],
});
