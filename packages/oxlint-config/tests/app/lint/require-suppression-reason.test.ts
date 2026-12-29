import { assert, describe, it } from '@effect/vitest';

import { requireSuppressionReason } from '#src/app/lint/require-suppression-reason.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The directive of the Effect diagnostics, on its own: the type check
 * reads one in a string too, and reports that it silences nothing.
 */
const EFFECT_DIRECTIVE = '@effect-diagnostics';

/**
 * The diagnostic of a directive that gives no reason.
 */
const unreasoned = (directive: string, remedy: string) => {
  return {
    data: {
      directive,
      remedy,
    },
    messageId: 'unreasoned',
  };
};

/**
 * How the reason of a comment is given that its tool takes with nothing else in it.
 */
const before = (directive: string) => {
  return `Write the reason in a comment of its own, no JSDoc, right before it: its tool takes \`${directive}\` with nothing else in the comment.`;
};

describe('house/require-suppression-reason', () => {
  it('asks for the cause to be fixed first', () => {
    assert.include(messageOf(requireSuppressionReason, 'unreasoned'), 'fix what the tool reports');
  });
});

ruleTester.run('house/require-suppression-reason', requireSuppressionReason, {
  invalid: [
    {
      code: '// oxlint-disable-next-line no-console\nconsole.log(1);',
      errors: [unreasoned('oxlint-disable-next-line', 'Write `oxlint-disable-next-line <rule> -- <reason>`.')],
      name: 'a lint directive that names a rule',
    },
    {
      code: '/* eslint-disable no-console */\nconsole.log(1);',
      errors: [unreasoned('eslint-disable', 'Write `eslint-disable <rule> -- <reason>`.')],
      name: "a lint directive of a whole file, in ESLint's name",
    },
    {
      code: 'console.log(1); // oxlint-disable-line no-console',
      errors: [unreasoned('oxlint-disable-line', 'Write `oxlint-disable-line <rule> -- <reason>`.')],
      name: 'a lint directive of its own line',
    },
    {
      code: '// oxlint-disable-next-line\nconsole.log(1);',
      errors: [unreasoned('oxlint-disable-next-line', 'Write `oxlint-disable-next-line <rule> -- <reason>`.')],
      name: 'a lint directive that names no rule',
    },
    {
      code: '// oxlint-disable-next-line no-console because it is a script\nconsole.log(1);',
      errors: [unreasoned('oxlint-disable-next-line', 'Write `oxlint-disable-next-line <rule> -- <reason>`.')],
      name: 'a reason without the dashes, which Oxlint reads as rules',
    },
    {
      code: '// oxlint-disable-next-line no-console -- no console\nconsole.log(1);',
      errors: [unreasoned('oxlint-disable-next-line', 'Write `oxlint-disable-next-line <rule> -- <reason>`.')],
      name: "a reason that repeats the rule's name",
    },
    {
      code: '// oxlint-disable-next-line no-console -- ... --\nconsole.log(1);',
      errors: [unreasoned('oxlint-disable-next-line', 'Write `oxlint-disable-next-line <rule> -- <reason>`.')],
      name: 'a reason of punctuation',
    },
    {
      code: '// oxlint-disable-next-line no-console -- needed\nconsole.log(1);',
      errors: [unreasoned('oxlint-disable-next-line', 'Write `oxlint-disable-next-line <rule> -- <reason>`.')],
      name: 'a reason of one word',
    },
    {
      code: '// react-doctor-disable-next-line react-doctor/no-array-index-as-key\nconst value = 1;',
      errors: [unreasoned('react-doctor-disable-next-line', 'Write `react-doctor-disable-next-line <rule> -- <reason>`.')],
      name: 'a directive of React Doctor for the next line',
    },
    {
      code: 'const value = 1; /* react-doctor-disable-line react-doctor/no-array-index-as-key */',
      errors: [unreasoned('react-doctor-disable-line', 'Write `react-doctor-disable-line <rule> -- <reason>`.')],
      name: 'a directive of React Doctor for its own line, in a block',
    },
    {
      code: '/* react-doctor-disable */\nconst value = 1;',
      errors: [unreasoned('react-doctor-disable', 'Write `react-doctor-disable <rule> -- <reason>`.')],
      name: 'a directive of React Doctor for a file',
    },
    {
      code: '// @ts-ignore\nconst value: string = 1;',
      errors: [unreasoned('@ts-ignore', 'Write `@ts-ignore <reason>`.')],
      name: 'a type error that is ignored',
    },
    {
      code: '// @ts-expect-error TS2322\nconst value: string = 1;',
      errors: [unreasoned('@ts-expect-error', 'Write `@ts-expect-error <reason>`.')],
      name: 'a type error that is expected, with its code alone',
    },
    {
      code: '/* The value.\n * @ts-ignore */\nconst value: string = 1;',
      errors: [unreasoned('@ts-ignore', 'Write `@ts-ignore <reason>`.')],
      name: 'a type error that is ignored on the last line of a block',
    },
    {
      code: '// @ts-nocheck\nconst value: string = 1;',
      errors: [unreasoned('@ts-nocheck', 'Write `@ts-nocheck <reason>`.')],
      name: 'a file whose types are not checked',
    },
    {
      code: `// ${EFFECT_DIRECTIVE}-next-line schemaNumber:off\nconst value = 1;`,
      errors: [unreasoned('@effect-diagnostics-next-line', 'Write `@effect-diagnostics-next-line <rule>:off -- <reason>`.')],
      name: 'an Effect diagnostic, off for the next line',
    },
    {
      code: `/**\n * ${EFFECT_DIRECTIVE} schemaNumber:skip-file\n */\nconst value = 1;`,
      errors: [unreasoned('@effect-diagnostics', 'Write `@effect-diagnostics <rule>:off -- <reason>`.')],
      name: 'an Effect diagnostic, off for a file, in a JSDoc comment',
    },
    {
      code: '/* v8 ignore next -- @preserve */\nconst value = 1;',
      errors: [unreasoned('v8 ignore next', 'Write `v8 ignore next -- <reason>`.')],
      name: 'code left out of the coverage, with the word that keeps the comment',
    },
    {
      code: '/* istanbul ignore start */\nconst value = 1;\n/* istanbul ignore stop */',
      errors: [unreasoned('istanbul ignore start', 'Write `istanbul ignore start -- <reason>`.')],
      name: 'a range left out of the coverage',
    },
    {
      code: '// oxfmt-ignore\nconst value = 1;',
      errors: [unreasoned('oxfmt-ignore', before('oxfmt-ignore'))],
      name: 'the formatter, with nothing before',
    },
    {
      code: '/**\n * The value of the table.\n */\n// prettier-ignore\nconst value = 1;',
      errors: [unreasoned('prettier-ignore', before('prettier-ignore'))],
      name: 'the formatter, below a JSDoc comment, which describes the code',
    },
    {
      code: '// The columns line up.\n\n// oxfmt-ignore\nconst value = 1;',
      errors: [unreasoned('oxfmt-ignore', before('oxfmt-ignore'))],
      name: 'the formatter, with a comment that stands further up',
    },
    {
      code: 'const load = async (url: string) => import(/* @vite-ignore */ url);',
      errors: [unreasoned('@vite-ignore', before('@vite-ignore'))],
      name: 'an import Vite does not read',
    },
    {
      code: '// The list is fixed. // react-doctor-disable-next-line react-doctor/no-array-index-as-key\nconst value = 1;',
      errors: [unreasoned('react-doctor-disable-next-line', 'Write `react-doctor-disable-next-line <rule> -- <reason>`.')],
      name: 'a directive of React Doctor behind the words of a comment, which it reads too',
    },
    {
      code: `// ${EFFECT_DIRECTIVE}-next-line schemaNumber:OFF\nconst value = 1;`,
      errors: [unreasoned('@effect-diagnostics-next-line', 'Write `@effect-diagnostics-next-line <rule>:off -- <reason>`.')],
      name: 'an Effect diagnostic, off in capitals',
    },
    {
      code: `// @ts-ignore ${EFFECT_DIRECTIVE}-next-line schemaNumber:off -- the infinite ids are refused too\nconst value: string = 1;`,
      errors: [unreasoned('@ts-ignore', 'Write `@ts-ignore <reason>`.')],
      name: 'the first of two directives in a comment, whose reason belongs to the second',
    },
    {
      code: '/*\n * Only a crash gets here: v8 ignore start\n */\nconst value = 1;',
      errors: [unreasoned('v8 ignore start', 'Write `v8 ignore start -- <reason>`.')],
      name: 'a range left out of the coverage, from the end of a line',
    },
    {
      code: '/* oxlint-enable no-console */\n// oxfmt-ignore\nconst value = 1;',
      errors: [unreasoned('oxfmt-ignore', before('oxfmt-ignore'))],
      name: 'the formatter, below the end of another directive, which is no reason',
    },
  ],
  valid: [
    {
      code: '// oxlint-disable-next-line no-console -- the script prints its answer\nconsole.log(1);',
      name: 'a lint directive with its reason',
    },
    {
      code: '/* oxlint-disable no-console, no-alert -- the script prints its answer */\nconsole.log(1);',
      name: 'a lint directive of a file with its reason',
    },
    {
      code: '/* oxlint-disable no-console -- the script prints its answer */\nconsole.log(1);\n/* oxlint-enable no-console */',
      name: "the end of a lint directive's reach",
    },
    {
      code: '// oxlint-disabled rules are listed below\nconst value = 1;',
      name: 'a word that only starts like a directive',
    },
    {
      code: '// Write oxlint-disable-next-line with a reason.\nconst value = 1;',
      name: 'prose about a directive',
    },
    {
      code: "const value = '// @ts-ignore';",
      name: 'a directive in a string',
    },
    {
      code: '// react-doctor-disable-next-line react-doctor/no-array-index-as-key -- the list never changes\nconst value = 1;',
      name: 'a directive of React Doctor with its reason',
    },
    {
      code: '// @ts-expect-error The key is missing.\nconst value: string = 1;',
      name: 'a type error with its reason',
    },
    {
      code: '/* @ts-ignore: the package has no types */\nconst value: string = 1;',
      name: 'a type error with its reason after a colon',
    },
    {
      code: `// ${EFFECT_DIRECTIVE}-next-line schemaNumber:off -- the infinite ids are refused too\nconst value = 1;`,
      name: 'an Effect diagnostic with its reason',
    },
    {
      code: `// ${EFFECT_DIRECTIVE} schemaNumber:error\nconst value = 1;`,
      name: 'an Effect diagnostic that is made stricter',
    },
    {
      code: '/* v8 ignore next 3 -- @preserve only a crash gets here */\nconst value = 1;',
      name: 'code left out of the coverage with its reason',
    },
    {
      code: '// The columns line up,\n// as the table does.\n// oxfmt-ignore\nconst value = 1;',
      name: 'the formatter, with the reason right before',
    },
    {
      code: '// The columns line up.\n// oxfmt-ignore\n/**\n * The value.\n */\nconst value = 1;',
      name: 'the formatter, with the reason before and the JSDoc comment after',
    },
    {
      code: 'const load = async (url: string) => import(/* the user names it */ /* @vite-ignore */ url);',
      name: 'an import Vite does not read, with the reason on its line',
    },
  ],
});
