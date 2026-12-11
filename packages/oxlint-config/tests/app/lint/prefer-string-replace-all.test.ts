import { preferStringReplaceAll } from '#src/app/lint/prefer-string-replace-all.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'stringReplaceAll',
};

ruleTester.run('house/prefer-string-replace-all', preferStringReplaceAll, {
  invalid: [
    {
      code: "const slug = pipe(name, String.split('/'), Array.join('-'));",
      errors: [ERROR],
      name: 'a split piped straight into a join',
    },
    {
      code: "const path = relative.pipe(String.split(sep), Array.join('/'));",
      errors: [ERROR],
      name: 'the pipe method of the text',
    },
    {
      code: "const list = pipe(text, String.trim, String.split(','), Array.join(';'), String.toUpperCase);",
      errors: [ERROR],
      name: 'the split and the join between other steps',
    },
    {
      code: "const slug = Array.join(String.split(name, '/'), '-');",
      errors: [ERROR],
      name: 'a data-first split given to a data-first join',
    },
    {
      code: "const slug = pipe(String.split(name, '/'), Array.join('-'));",
      errors: [ERROR],
      name: 'a data-first split piped into a join',
    },
    {
      code: "import { Array as Arr, String as Str, pipe as flow } from 'effect'; const slug = flow(name, Str.split('/'), Arr.join('-'));",
      errors: [ERROR],
      name: 'aliased imports',
    },
    {
      code: "const slug = name.split('/').join('-');",
      errors: [ERROR],
      name: 'the native split and join',
    },
    {
      code: "const words = text.split(/\\s+/u).join(' ');",
      errors: [ERROR],
      name: 'the native split on a regular expression',
    },
  ],
  valid: [
    "const slug = pipe(name, String.replaceAll('/', '-'));",
    "const slug = pipe(name, String.split('/'), Array.map(String.trim), Array.join('-'));",
    "const spaced = pipe(name, String.split(''), Array.join(' '));",
    "const spaced = name.split('').join(' ');",
    "const head = name.split('/', 2).join('-');",
    "const listed = name.split('/').join();",
    "const parts = name.split('/');",
    "const joined = parts.join('-');",
    "import { Array, String } from 'other'; const slug = pipe(name, String.split('/'), Array.join('-'));",
  ],
});
