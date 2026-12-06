import { noLineBreakEscapeInUnindent } from '#src/app/lint/no-line-break-escape-in-unindent.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import of `unindent` the cases start with.
 */
const IMPORT = "import { unindent } from '@microeinhundert/effect-kit';\n";

/**
 * The diagnostic of an escape the template reads as a line feed, with the escape and its doubled form.
 */
const lineFeed = (escape: string) => {
  return {
    data: {
      doubled: `\\${escape}`,
      escape,
    },
    messageId: 'lineFeed',
  };
};

/**
 * The diagnostic of an escape the template reads as a carriage return, with the escape and its doubled form.
 */
const carriageReturn = (escape: string) => {
  return {
    data: {
      doubled: `\\${escape}`,
      escape,
    },
    messageId: 'carriageReturn',
  };
};

ruleTester.run('house/no-line-break-escape-in-unindent', noLineBreakEscapeInUnindent, {
  invalid: [
    {
      code: `${IMPORT}const script = unindent\`\n  #!/bin/sh\n  printf '%s\\n' "$1"\n\`;`,
      errors: [lineFeed('\\n')],
      name: 'line feed escape in a multi-line tagged template',
    },
    {
      code: `${IMPORT}const script = unindent(\`\n  #!/bin/sh\n  printf '%s\\n' "$1"\n\`);`,
      errors: [lineFeed('\\n')],
      name: 'line feed escape in a multi-line template passed to the function form',
    },
    {
      code: `${IMPORT}const script = unindent\`\n  printf '\\r'\n  echo done\n\`;`,
      errors: [carriageReturn('\\r')],
      name: 'carriage return escape',
    },
    {
      code: `${IMPORT}const script = unindent\`\n  a\\x0A\n  b\\u000a\n  c\\u{a}\n  d\\x0d\n\`;`,
      errors: [lineFeed('\\x0A'), lineFeed('\\u000a'), lineFeed('\\u{a}'), carriageReturn('\\x0d')],
      name: 'line break escapes spelled by their code point',
    },
    {
      code: `${IMPORT}const script = unindent\`\n  echo \${first}\\n\n  echo \${second}\n\`;`,
      errors: [lineFeed('\\n')],
      name: 'escape in a piece after an interpolated value',
    },
    {
      code: `${IMPORT}const script = unindent\`\n  a\\\\\\n\n\`;`,
      errors: [lineFeed('\\n')],
      name: 'escape after an escaped backslash',
    },
    {
      code: "import { unindent as dedent } from '@microeinhundert/effect-kit';\nconst script = dedent`\n  printf '\\n'\n`;",
      errors: [lineFeed('\\n')],
      name: 'unindent imported under another name',
    },
    {
      code: "import * as kit from '@microeinhundert/effect-kit';\nconst script = kit.unindent`\n  printf '\\n'\n`;",
      errors: [lineFeed('\\n')],
      name: 'unindent read from a namespace import',
    },
    {
      code: "import { unindent } from '#src/shared/lib/unindent.ts';\nconst script = unindent`\n  printf '\\n'\n`;",
      errors: [lineFeed('\\n')],
      name: 'unindent imported inside its own package',
    },
  ],
  valid: [
    {
      code: `${IMPORT}const script = unindent\`\n  #!/bin/sh\n  printf '%s\\\\n' "$1"\n\`;`,
      name: 'doubled escape, which the template reads as a backslash and an n',
    },
    {
      code: `${IMPORT}const lines = unindent\`\\n  a\\n  b\`;`,
      name: 'single-line template, whose line breaks are all escapes',
    },
    {
      code: `${IMPORT}const script = unindent\`a\\\n  b\\n\`;`,
      name: 'template whose only line break in the source is a line continuation',
    },
    {
      code: `${IMPORT}const table = unindent\`\n  name\\tsize\n  atlas\\t3\n\`;`,
      name: 'tab escape, which adds no line',
    },
    {
      code: `${IMPORT}const script = unindent\`\n  a\\\\\n  b\n\`;`,
      name: 'escaped backslash at a line end',
    },
    {
      code: "const script = unindent`\n  printf '\\n'\n`;",
      name: 'unindent that is not imported',
    },
    {
      code: "import { unindent } from 'other-package';\nconst script = unindent`\n  printf '\\n'\n`;",
      name: 'unindent of another package',
    },
    {
      code: "const script = String.raw`\n  printf '\\n'\n`;",
      name: 'template under another tag',
    },
    {
      code: `${IMPORT}const script = unindent(String.raw\`\n  printf '\\n'\n\`);`,
      name: 'raw template passed to the function form',
    },
    {
      code: "const script = `\n  printf '\\n'\n`;",
      name: 'untagged template',
    },
  ],
});
