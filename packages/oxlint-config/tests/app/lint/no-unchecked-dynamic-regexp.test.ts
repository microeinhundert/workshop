import { noUncheckedDynamicRegexp } from '#src/app/lint/no-unchecked-dynamic-regexp.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A construction of a regular expression from a pattern written at run time, reported once.
 */
const dynamic = (code: string) => {
  return {
    code,
    errors: [
      {
        messageId: 'dynamicRegExp',
      },
    ],
  };
};

ruleTester.run('house/no-unchecked-dynamic-regexp', noUncheckedDynamicRegexp, {
  invalid: [
    dynamic('const matches = (pattern: string, name: string) => { return new RegExp(pattern, "u").test(name); };'),
    dynamic('const compile = (pattern: string) => { return RegExp(pattern, "u"); };'),
    dynamic('const compile = (pattern: string) => { return new globalThis.RegExp(pattern); };'),
    dynamic("import { RegExp } from 'effect'; const compile = (pattern: string) => { return new RegExp.RegExp(pattern, 'u'); };"),
    dynamic('const whole = (pattern: string) => { return new RegExp(`^(?:${pattern})$`, "u"); };'),
    dynamic('const word = (name: string) => { return new RegExp(`\\\\b${name}\\\\b`, "u"); };'),
    dynamic('const compile = (config: { keyPattern: string }) => { return new RegExp(config.keyPattern, "u"); };'),
    dynamic('let prefix = "ref_"; prefix = "image_"; const pattern = new RegExp(`${prefix}\\\\d+`, "gu");'),
    dynamic('const compile = (pattern: string) => { return new RegExp(String.raw`^${pattern}`, "u"); };'),
    dynamic('const compile = (pattern: string, anchored: boolean) => { return new RegExp(anchored ? `^${pattern}` : pattern, "u"); };'),
    dynamic('const compile = (pattern: string) => { return new RegExp("^" + pattern, "u"); };'),
    dynamic("import { Array } from 'effect'; const anyOf = (words: readonly string[]) => { return new RegExp(Array.join(words, '|'), 'u'); };"),
    dynamic("import { Array } from 'effect'; const anyOf = (words: readonly string[], separator: string) => { return new RegExp(Array.join(Array.map(words, RegExp.escape), separator), 'u'); };"),
    dynamic('const filter = Schema.makeFilter((text: string) => { return true; }); const compile = (text: string) => { return new RegExp(text, "u"); };'),
    {
      code: 'const compile = (pattern: string) => { return new RegExp(pattern, "u"); };',
      errors: [
        {
          message:
            'Check a regular expression whose pattern is known only at run time in a `Schema.makeFilter` when the configuration loads, so a bad pattern is refused there instead of throwing on every call; compile the checked text in the one helper beside that filter, exempted from this rule with its reason. A literal pattern, a `const` holding one, and a value passed through `RegExp.escape(…)` need no check.',
        },
      ],
    },
  ],
  valid: [
    'const pattern = new RegExp("^[a-z]+$", "u");',
    'const pattern = new RegExp(/^[a-z]+$/u);',
    'const pattern = new RegExp(`^[a-z]+$`, "u");',
    "import { RegExp } from 'effect'; const pattern = new RegExp.RegExp('`([^`]+)`', 'gu');",
    'const PREFIX = "ref_image_"; const pattern = new RegExp(`${PREFIX}\\\\d+`, "gu");',
    'const SUFFIX = `\\\\d+`; const PREFIX = "ref_" + "image_"; const pattern = new RegExp(PREFIX + SUFFIX, "gu");',
    "import { RegExp } from 'effect'; const word = (token: string) => { return new RegExp.RegExp(`(?:^|\\\\s)${RegExp.escape(token)}(?:$|\\\\s)`, 'u'); };",
    "import { RegExp, String } from 'effect'; const line = (delimiter: string, tabs: boolean) => { return new RegExp.RegExp(`^${tabs ? String.String.raw`\\t*` : ''}${RegExp.escape(delimiter)}$`, 'mu'); };",
    'const literal = (text: string) => { return new RegExp(RegExp.escape(text), "u"); };',
    "import { Array, RegExp } from 'effect'; const anyOf = (words: readonly string[]) => { const alternation = Array.join(Array.map(words, RegExp.escape), '|'); return new RegExp.RegExp(`(?:${alternation})`, 'u'); };",
    'const RegExpTextSchema = Schema.NonEmptyString.check(Schema.makeFilter((text) => { return Result.isSuccess(Result.try(() => { return new RegExp(text, "u"); })); }));',
    "import { Schema as S } from 'effect'; const checked = S.makeFilter((text: string) => { return new RegExp(text, 'u').test(''); });",
    'const notARegExp = (pattern: string) => { return new Pattern(pattern); };',
    'const fromFlags = new RegExp("a", flags);',
  ],
});
