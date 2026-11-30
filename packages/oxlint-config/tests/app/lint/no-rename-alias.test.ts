import { noRenameAlias } from '#src/app/lint/no-rename-alias.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'renameAlias',
};

ruleTester.run('studio/no-rename-alias', noRenameAlias, {
  invalid: [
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
  ],
  valid: [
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
