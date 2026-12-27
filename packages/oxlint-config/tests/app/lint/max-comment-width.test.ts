import { assert, describe, it } from '@effect/vitest';
import { Array, String } from 'effect';

import { maxCommentWidth } from '#src/app/lint/max-comment-width.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'tooWide',
};

/**
 * Text of a known width: five-letter words, each one a letter, joined by spaces.
 */
const words = (count: number) => {
  return Array.join(Array.replicate('wordy', count), ' ');
};

describe('house/max-comment-width', () => {
  it('names the sequence that restores comments after a rename: lint --fix, then vp fmt', () => {
    const message = messageOf(maxCommentWidth, 'tooWide');

    assert.include(message, '`lint --fix`');
    assert.include(message, '`vp fmt`');
    assert.include(message, 'rename');
  });
});

ruleTester.run('house/max-comment-width', maxCommentWidth, {
  invalid: [
    {
      code: `/**\n * ${words(30)}\n */\nconst value = 1;`,
      errors: [ERROR],
      name: 'a JSDoc line past the width, filled again with the rest of its paragraph',
      output: `/**\n * ${words(19)}\n * ${words(11)}\n */\nconst value = 1;`,
    },
    {
      code: `/**\n * Short.\n *\n * ${words(30)} tail.\n * More.\n */\nconst value = 1;`,
      errors: [ERROR],
      name: 'only the paragraph that holds the line is filled again',
      output: `/**\n * Short.\n *\n * ${words(19)}\n * ${words(11)} tail. More.\n */\nconst value = 1;`,
    },
    {
      code: `function run() {\n  /**\n   * ${words(30)}\n   */\n  const value = 1;\n}`,
      errors: [ERROR],
      name: 'a JSDoc comment indented with its code keeps the indentation',
      output: `function run() {\n  /**\n   * ${words(19)}\n   * ${words(11)}\n   */\n  const value = 1;\n}`,
    },
    {
      code: `/**\n * - ${words(30)}\n *   tail.\n * - Next.\n */\nconst value = 1;`,
      errors: [ERROR],
      name: 'a list item keeps its marker and indents its continuation under the text',
      output: `/**\n * - ${words(19)}\n *   ${words(11)} tail.\n * - Next.\n */\nconst value = 1;`,
    },
    {
      code: `// ${words(30)}\nconst value = 1;`,
      errors: [ERROR],
      name: 'a line comment past the width',
      output: `// ${words(19)}\n// ${words(11)}\nconst value = 1;`,
    },
    {
      code: `function run() {\n  // ${words(30)}\n  // tail.\n  return 1;\n}`,
      errors: [ERROR],
      name: 'a run of line comments is filled again as one paragraph, under its own indentation',
      output: `function run() {\n  // ${words(19)}\n  // ${words(11)} tail.\n  return 1;\n}`,
    },
  ],
  valid: [
    `/**\n * ${words(19)}\n */\nconst value = 1;`,
    `// ${words(19)}\nconst value = 1;`,
    {
      code: `/**\n * https://example.test/${String.repeat('a', 130)}\n */\nconst value = 1;`,
      name: 'an address that cannot be broken',
    },
    {
      code: `/**\n * \`\`\`ts\n * ${words(30)}\n * \`\`\`\n */\nconst value = 1;`,
      name: 'a code fence',
    },
    {
      code: `/**\n * @example\n * ${words(30)}\n */\nconst value = 1;`,
      name: 'the code of an @example',
    },
    {
      code: `/**\n * | ${words(30)} |\n */\nconst value = 1;`,
      name: 'a table row',
    },
    {
      code: `const value = 1; // ${words(30)}`,
      name: 'a comment after code',
    },
    {
      code: `// oxlint-disable-next-line no-console -- ${words(30)}\nconsole.log(1);`,
      name: 'a directive of another tool',
    },
    {
      code: `// react-doctor-disable-next-line react-doctor/no-x -- ${words(30)}\nconsole.log(1);`,
      name: 'a directive of React Doctor, whose reason has to stay on its line',
    },
    {
      code: `/// <reference types="${words(30)}" />\nconst value = 1;`,
      name: 'a triple-slash directive',
    },
    {
      code: `const text = '${words(30)}';`,
      name: 'code, which the formatter wraps',
    },
  ],
});
