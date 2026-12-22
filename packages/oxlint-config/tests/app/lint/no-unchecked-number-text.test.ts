import { noUncheckedNumberText } from '#src/app/lint/no-unchecked-number-text.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'uncheckedText',
};

ruleTester.run('house/no-unchecked-number-text', noUncheckedNumberText, {
  invalid: [
    {
      code: "import { Schema } from 'effect'; const decodePort = Schema.decodeOption(Schema.FiniteFromString.pipe(Schema.decodeTo(PortSchema)));",
      errors: [
        {
          message:
            '`Schema.FiniteFromString` reads its text as `Number(text)` does: blank text is 0 and `0x10` is 16. Check the text first: `Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString))`, with `Schema.isPattern(…)` for a narrower form, such as digits alone.',
        },
      ],
      name: 'a finite number read from text',
    },
    {
      code: "import * as S from 'effect/Schema'; const Port = S.NumberFromString;",
      errors: [ERROR],
      name: 'a number read from text, through a namespace import',
    },
    {
      code: "import { Schema, SchemaTransformation as T } from 'effect'; const Port = Schema.String.pipe(Schema.decodeTo(Schema.Finite, T.numberFromString));",
      errors: [ERROR],
      name: 'the transformation on text without a check',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Port = Schema.String.check(Schema.isNonEmpty()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));",
      errors: [ERROR],
      name: 'the transformation on text whose check lets 0x10 through',
    },
    {
      code: "import { Schema } from 'effect'; const Port = Schema.FiniteFromString.check(Schema.isInt()).pipe(Schema.decodeTo(PortSchema));",
      errors: [ERROR],
      name: 'a check of the number, which comes after the text was read',
    },
    {
      code: "import { Schema } from 'effect'; const Named = Schema.Struct({ name: Schema.String.check(Schema.isPattern(/^a/u)) }).pipe(Schema.decodeTo(Schema.Struct({ count: Schema.FiniteFromString })));",
      errors: [ERROR],
      name: 'a pattern on another key of the schema the pipe starts from',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Text = Schema.String.check(Schema.isNonEmpty()); const Port = Text.pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));",
      errors: [ERROR],
      name: 'a constant that holds text without a check of its form',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Port = Schema.String.pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString), Schema.check(Schema.isStringFinite()));",
      errors: [ERROR],
      name: 'a check in a step after the coercion',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Port = Schema.Finite.pipe(Schema.encodeTo(Schema.String, SchemaTransformation.numberFromString));",
      errors: [ERROR],
      name: 'the encoding side given text without a check',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; import { PortSchema } from './port.ts'; const Port = PortSchema.pipe(Schema.encodeTo(Schema.String, SchemaTransformation.numberFromString));",
      errors: [ERROR],
      name: 'the encoding side given text without a check, for a number of another module',
    },
    {
      code: "import { Schema } from 'effect'; const Port = PortSchema.pipe(Schema.encodeTo(Schema.FiniteFromString));",
      errors: [ERROR],
      name: 'the codec as the encoding side',
    },
    {
      code: "import { Schema } from 'effect'; const Port = Schema.FiniteFromString.pipe(Schema.encodeTo(Schema.String));",
      errors: [ERROR],
      name: 'the codec encoded to text without a check',
    },
  ],
  valid: [
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Port = Schema.Finite.pipe(Schema.encodeTo(Schema.String.check(Schema.isStringFinite()), SchemaTransformation.numberFromString));",
      name: 'the encoding side given checked text',
    },
    {
      code: "import { pipe, Schema, SchemaTransformation } from 'effect'; const Digits = Schema.String.check(Schema.isPattern(/^\\d+$/u)); const Port = pipe(Schema.Int, Schema.encodeTo(Digits, SchemaTransformation.numberFromString), Schema.brand('Port'));",
      name: 'the encoding side given a constant that carries the pattern, through the pipe function',
    },
    {
      code: "import { Schema } from 'effect'; const Port = Schema.FiniteFromString.pipe(Schema.encodeTo(Schema.String.check(Schema.isStringFinite())));",
      name: 'the codec encoded to checked text',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Digits = Schema.String.check(Schema.isPattern(/^\\d+$/u)); const Port = Digits.pipe(Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString));",
      name: 'a constant that carries the pattern',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const DIGITS = Schema.isPattern(/^\\d+$/u); const Digits = Schema.String.check(DIGITS).annotate({ expected: 'digits' }); const Port = Digits.pipe(Schema.brand('Port'), Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString));",
      name: 'a constant check, an annotation and a brand on the way',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Port = Schema.String.pipe(Schema.check(Schema.isStringFinite()), Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));",
      name: 'a check in a step before the coercion',
    },
    {
      code: "import { Schema } from 'effect'; import { Digits } from './digits.ts'; const Port = Digits.pipe(Schema.decodeTo(Schema.FiniteFromString));",
      name: 'the text of another module, whose check the file does not show',
    },
    {
      code: "import { Schema, SchemaTransformation } from 'effect'; const Port = Schema.String.check(Schema.isPattern(/^[0-9]+$/u)).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));",
      name: 'the transformation on text with a pattern',
    },
    {
      code: "import { pipe, Schema, SchemaTransformation } from 'effect'; const Port = pipe(Schema.String.check(Schema.isStringFinite()), Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));",
      name: 'the transformation on text checked as a finite number, through the pipe function',
    },
    {
      code: "import { Schema } from 'effect'; const Port = Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.FiniteFromString));",
      name: 'the codec on checked text',
    },
    {
      code: "import { Schema } from 'effect'; const Point = Schema.TemplateLiteralParser([Schema.Finite, ',', Schema.Finite]);",
      name: 'a number of a template literal, which the template checks',
    },
    {
      code: "import { Schema } from './schema.ts'; const Port = Schema.FiniteFromString;",
      name: 'a codec of another module',
    },
  ],
});
