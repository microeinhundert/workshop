import type { JsonRecord, Keywords, SchemaDocument } from '@microeinhundert/docs/generators';
import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Function, Match, Number, Option, pipe, Predicate, Record, Schema, String } from 'effect';

import { exampleValue } from '#src/shared/model/reference/example-value.ts';
import { itemSchema, keywordsFor, propertySchema } from '#src/shared/model/reference/schema-fit.ts';
import { descriptionOf, isNever } from '#src/shared/model/reference/schema-keywords.ts';

/**
 * The language a value is written in: TypeScript, as a configuration writes it, or JSON with comments, as a protocol
 * message travels (without the comments).
 */
type CodeLanguage = 'jsonc' | 'ts';

/**
 * A value to write as code, the JSON Schema it follows and the document that Schema's references resolve in.
 */
export interface SchemaExample {
  readonly document: SchemaDocument;
  readonly schema: Schema.Json;
  readonly value: Schema.Json;
}

/**
 * How a value is written: its language, and whether the properties its Schema lists that it leaves out are shown,
 * commented out with an example after their description, or left out.
 */
export interface CodeStyle {
  readonly absent: 'commented' | 'omitted';
  readonly language: CodeLanguage;
}

/**
 * Where a value is written: its style, the document its Schema's references resolve in, its indentation, whether
 * descriptions are written as comments (not inside a property that is itself commented out), and how a value inside
 * it is written.
 */
interface WriteContext extends CodeStyle {
  readonly comments: boolean;
  readonly document: SchemaDocument;
  readonly indent: string;
  readonly write: (value: Schema.Json, schema: Schema.Json, context: WriteContext) => string;
}

/**
 * The indentation of one level.
 */
const INDENT = '  ';

/**
 * The width a comment line is wrapped at, its indentation included.
 */
const COMMENT_WIDTH = 100;

/**
 * What a comment line starts with after its indentation.
 */
const COMMENT_MARK = '// ';

/**
 * The widest a list of plain values is written on one line.
 */
const INLINE_WIDTH = 60;

/**
 * A word of a description a comment is wrapped between: its characters up to a space, a span of inline code kept whole.
 */
const WORD = /(?:`[^`]*`|[^\s`])+/gu;

/**
 * A key TypeScript writes without quotes.
 */
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/u;

/**
 * No lines.
 */
const NO_LINES: readonly string[] = [];

/**
 * A JSON value other than a string as JSON text, which TypeScript writes alike.
 */
const jsonText = Schema.encodeOption(Schema.fromJsonString(Schema.Json));

/**
 * A string with its backslashes, line breaks and the given quote escaped.
 */
const escaped = (text: string, quote: string) => {
  return pipe(text, String.replaceAll('\\', '\\\\'), String.replaceAll(quote, `\\${quote}`), String.replaceAll('\n', '\\n'));
};

/**
 * A string as the language writes it: in double quotes in JSON with comments, in single quotes in TypeScript.
 */
const stringText = (text: string, language: CodeLanguage) => {
  return Match.value(language).pipe(
    Match.when('jsonc', () => {
      return `"${escaped(text, '"')}"`;
    }),
    Match.when('ts', () => {
      return `'${escaped(text, "'")}'`;
    }),
    Match.exhaustive,
  );
};

/**
 * A key of an object as the language writes it: bare in TypeScript where it is an identifier, quoted otherwise.
 */
const keyText = (key: string, language: CodeLanguage) => {
  const bare = language === 'ts';

  if (bare && IDENTIFIER.test(key)) {
    return key;
  }

  return stringText(key, language);
};

/**
 * Words joined into lines of at most the given width, as many on each line as fit, a word wider than the width on a
 * line of its own.
 */
const wrapWords = (words: readonly string[], width: number): readonly string[] => {
  if (Array.isReadonlyArrayEmpty(words)) {
    return NO_LINES;
  }

  const ends = Array.drop(
    Array.scan(words, -1, (length, word) => {
      return length + 1 + word.length;
    }),
    1,
  );

  const fitting = Number.max(
    1,
    Array.filter(ends, (end) => {
      return end <= width;
    }).length,
  );

  return [Array.join(Array.take(words, fitting), ' '), ...wrapWords(Array.drop(words, fitting), width)];
};

/**
 * A description as comment lines at the given indentation, wrapped at the comment width.
 */
export const commentLines = (description: string, indent: string): readonly string[] => {
  const words = pipe(description, String.match(WORD), Option.getOrElse(Function.constant(NO_LINES)));

  return Array.map(wrapWords(words, COMMENT_WIDTH - indent.length - COMMENT_MARK.length), (line) => {
    return pipe(indent, String.concat(COMMENT_MARK), String.concat(line));
  });
};

/**
 * The context one level deeper.
 */
const deeper = (context: WriteContext): WriteContext => {
  return {
    ...context,
    indent: String.concat(context.indent, INDENT),
  };
};

/**
 * The separator after an item of an object or a list: a comma, but none after the last in JSON.
 */
const separator = (last: boolean, language: CodeLanguage) => {
  const json = language === 'jsonc';

  if (last && json) {
    return '';
  }

  return ',';
};

/**
 * The description a property's Schema gives it, as comment lines at the context's indentation; none where comments
 * are not written.
 */
const descriptionLines = (schema: Schema.Json, context: WriteContext): readonly string[] => {
  if (!context.comments) {
    return NO_LINES;
  }

  return Option.match(descriptionOf(schema, context.document), {
    onNone: Function.constant(NO_LINES),
    onSome: (description) => {
      return commentLines(description, context.indent);
    },
  });
};

/**
 * A property an object leaves out, commented out: its description, then the property with an example value, each
 * line behind `//`.
 */
const absentProperty = (key: string, schema: Schema.Json, context: WriteContext) => {
  const code = context.write(exampleValue(schema, context.document), schema, {
    ...context,
    absent: 'omitted',
    comments: false,
    indent: '',
  });

  const lines = Array.map(String.split(`${keyText(key, context.language)}: ${code},`, '\n'), (line) => {
    return pipe(context.indent, String.concat(COMMENT_MARK), String.concat(line));
  });

  return [...descriptionLines(schema, context), ...lines];
};

/**
 * The properties an object's Schema lists that the object leaves out, commented out; none when the style leaves them
 * out.
 */
const absentLines = (value: JsonRecord, keywords: Keywords, context: WriteContext): readonly string[] => {
  return Match.value(context.absent).pipe(
    Match.when('omitted', Function.constant(NO_LINES)),
    Match.when('commented', () => {
      const absent = Array.filter(Record.toEntries(keywords.properties ?? {}), ([key, schema]) => {
        return !Record.has(value, key) && !isNever(schema);
      });

      return Array.flatMap(absent, ([key, schema]) => {
        return absentProperty(key, schema, context);
      });
    }),
    Match.exhaustive,
  );
};

/**
 * An object as code, each property on its own line after the comment of its description, then the properties it
 * leaves out where the style shows them.
 */
const objectCode = (value: JsonRecord, keywords: Keywords, context: WriteContext) => {
  const inner = deeper(context);
  const entries = Record.toEntries(value);
  const absent = absentLines(value, keywords, inner);

  if (Array.isReadonlyArrayEmpty(entries) && Array.isReadonlyArrayEmpty(absent)) {
    return '{}';
  }

  const lines = Array.flatMap(entries, ([key, field], index) => {
    const schema = propertySchema(keywords, key);
    const code = context.write(field, schema, inner);

    return [...descriptionLines(schema, inner), `${inner.indent}${keyText(key, context.language)}: ${code}${separator(index === entries.length - 1, context.language)}`];
  });

  return Array.join(['{', ...lines, ...absent, String.concat(context.indent, '}')], '\n');
};

/**
 * A list as code: on one line when its items are short plain values, else one item a line.
 */
const arrayCode = (value: readonly Schema.Json[], keywords: Keywords, context: WriteContext) => {
  const inner = deeper(context);

  const items = Array.map(value, (item, index) => {
    return context.write(item, itemSchema(keywords, index), inner);
  });

  const inline = `[${Array.join(items, ', ')}]`;

  if (Array.every(value, Predicate.not(Predicate.isObjectOrArray)) && inline.length <= INLINE_WIDTH) {
    return inline;
  }

  const lines = Array.map(items, (item, index) => {
    return pipe(inner.indent, String.concat(item), String.concat(separator(index === items.length - 1, context.language)));
  });

  return Array.join(['[', ...lines, String.concat(context.indent, ']')], '\n');
};

/**
 * A value as code in the context's language, the descriptions its Schema gives its properties as comments above them.
 */
const valueCode = (value: Schema.Json, schema: Schema.Json, context: WriteContext): string => {
  if (Predicate.isString(value)) {
    return stringText(value, context.language);
  }

  if (isJsonArray(value)) {
    return arrayCode(value, keywordsFor(value, schema, context.document), context);
  }

  if (isJsonObject(value)) {
    return objectCode(value, keywordsFor(value, schema, context.document), context);
  }

  return Option.getOrElse(jsonText(value), Function.constant('null'));
};

/**
 * A value as code in the given style, written at the start of a line, with the description its JSON Schema gives each
 * property as a comment above it.
 */
export const commentedCode = ({ document, schema, value }: SchemaExample, style: CodeStyle) => {
  return valueCode(value, schema, {
    ...style,
    comments: true,
    document,
    indent: '',
    write: valueCode,
  });
};
