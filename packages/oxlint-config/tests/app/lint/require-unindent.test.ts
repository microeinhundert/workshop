import { requireUnindent } from '#src/app/lint/require-unindent.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'columnZeroLine',
};

/**
 * The diagnostic of a snippet built by joining an array of literal lines.
 */
const LINE_ARRAY_ERROR = {
  messageId: 'lineArrayJoin',
};

ruleTester.run('house/require-unindent', requireUnindent, {
  invalid: [
    {
      code: 'const config = `{\n"name": "atlas"\n}`;',
      errors: [ERROR],
      name: 'snippet that continues at column 0',
    },
    {
      code: 'function write() {\n  return `\nset -eu\n  echo done\n`;\n}',
      errors: [ERROR],
      name: 'snippet with one line at column 0 among indented lines',
    },
    {
      code: 'const script = `#!/bin/sh\n  echo start\n${body}\n  echo end`;',
      errors: [ERROR],
      name: 'line that opens with an interpolated value at column 0',
    },
    {
      code: 'const page = html`<main>\n<p>${text}</p>\n</main>`;',
      errors: [ERROR],
      name: 'snippet under another tag',
    },
    {
      code: 'const page = Text.unindent`<main>\n<p>${text}</p>\n</main>`;',
      errors: [ERROR],
      name: 'tag that is a member named unindent',
    },
    {
      code: 'const fallback = `{\n"name": "atlas"\n}`;',
      errors: [
        {
          message:
            'This template literal continues at column 0. Indent its lines with the surrounding code and tag it with `unindent` from `@microeinhundert/effect-kit`, which removes that indentation; `unindent` keeps the indentation the lines have relative to each other, so a template whose indentation is part of its output (a generated source) is tagged too; where that package is unavailable (`@microeinhundert/oxlint-config`, which `@microeinhundert/effect-kit` lints with), indent the lines with the code and pass the template to `unindented` of `src/shared/lib/rule-scaffold.ts`.',
        },
      ],
      name: 'message that names the fallback where the tag is unavailable',
    },
    {
      code: "const source = Array.join(['export const a = 1;', `export const b = ${b};`], '\\n');",
      errors: [LINE_ARRAY_ERROR],
      name: 'literal lines joined by the Array.join of effect',
    },
    {
      code: "const source = ['first', 'second'].join(`\\n`);",
      errors: [LINE_ARRAY_ERROR],
      name: 'literal lines joined by the native join',
    },
  ],
  valid: [
    'const config = unindent`\n  {\n    "name": "atlas"\n  }\n`;',
    'const config = unindent`{\n"name": "atlas"\n}`;',
    'const line = `one line ${value}`;',
    'const lines = `first\n  second\n\n  third`;',
    'const lines = `first\n`;',
    'const call = `${run(\n  value,\n)} done`;',
    String.raw`const text = 'one\ntwo';`,
    "const state = Array.join(['missing', run.root, file], '\\n');",
    "const words = Array.join(['first', 'second'], ' ');",
    "const text = Array.join([...lines], '\\n');",
    "const text = Array.join(['only line'], '\\n');",
    "const text = Text.join(['first', 'second'], '\\n');",
  ],
});
