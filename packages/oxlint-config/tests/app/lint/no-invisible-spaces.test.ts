import { noInvisibleSpaces } from '#src/app/lint/no-invisible-spaces.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of one invisible space, named by its code point as four hexadecimal digits (`00A0`).
 */
const invisible = (hex: string) => {
  return {
    data: {
      codePoint: `U+${hex}`,
      escape: `\\u${hex}`,
    },
    messageId: 'invisibleSpace',
  };
};

ruleTester.run('studio/no-invisible-spaces', noInvisibleSpaces, {
  invalid: [
    {
      code: "expect(Locator.text('2.3\u00A0MiB'));",
      errors: [invisible('00A0')],
      output: "expect(Locator.text('2.3\\u00A0MiB'));",
    },
    {
      code: 'const NO_BREAK_SPACE = "\u00A0";',
      errors: [invisible('00A0')],
      output: 'const NO_BREAK_SPACE = "\\u00A0";',
    },
    {
      code: 'const time = `9:41\u202FAM ${zone}\u2009!`;',
      errors: [invisible('202F'), invisible('2009')],
      output: 'const time = `9:41\\u202FAM ${zone}\\u2009!`;',
    },
    {
      code: 'const joined = /a\u200Bb/u;',
      errors: [invisible('200B')],
      output: 'const joined = /a\\u200Bb/u;',
    },
    {
      code: 'const marked = "\uFEFFtext\u3000end";',
      errors: [invisible('FEFF'), invisible('3000')],
      output: 'const marked = "\\uFEFFtext\\u3000end";',
    },
    {
      code: '// Nov\u00A030\nconst day = 30;',
      errors: [invisible('00A0')],
      output: null,
    },
    {
      code: 'const size = <span>2.3\u00A0MiB</span>;',
      errors: [invisible('00A0')],
      languageOptions: {
        parserOptions: {
          lang: 'tsx',
        },
      },
      output: null,
    },
  ],
  valid: ["const text = '2.3\\u00A0MiB';", 'const NO_BREAK_SPACE = String.fromCodePoint(0xa0);', 'const spaced = `a b\tc`;', 'const label = "Café · 30 Nov";', '// A plain comment\nconst day = 30;'],
});
