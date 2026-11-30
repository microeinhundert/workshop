import { requireUnindent } from '#src/app/lint/require-unindent.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'columnZeroLine',
};

ruleTester.run('studio/require-unindent', requireUnindent, {
  invalid: [
    {
      code: 'const config = `{\n"name": "studio"\n}`;',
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
  ],
  valid: [
    'const config = unindent`\n  {\n    "name": "studio"\n  }\n`;',
    'const config = unindent`{\n"name": "studio"\n}`;',
    'const line = `one line ${value}`;',
    'const lines = `first\n  second\n\n  third`;',
    'const lines = `first\n`;',
    'const call = `${run(\n  value,\n)} done`;',
    String.raw`const text = 'one\ntwo';`,
  ],
});
