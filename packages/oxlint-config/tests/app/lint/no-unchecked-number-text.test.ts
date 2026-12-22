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
  ],
  valid: [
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
