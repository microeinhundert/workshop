import { Array, Function, Option, pipe, Result, String } from 'effect';

import { languageOf } from '#src/features/sources/model/source-language.ts';
import { sourceOf, type SourceText } from '#src/features/sources/model/source-text.ts';
import { type SourceToken, tokensIn } from '#src/features/sources/model/source-tokens.ts';

/**
 * HLSL as the stage holds it: a shader file, or a text in the C++ that builds a material.
 */
export interface HlslText {
  readonly file: string;
  /**
   * What holds it: a file of its own, a raw string that says so (`R"hlsl(…)hlsl"`)
   * or one that does not, or a plain string, whose lines the C++ puts together.
   */
  readonly kind: 'file' | 'raw' | 'string' | 'unmarked';
  /**
   * The line of its file it starts on, counted from 1.
   */
  readonly line: number;
  readonly source: SourceText;
}

/**
 * Whether a file is a shader.
 */
export const isShader = (file: string) => {
  return Option.contains(languageOf(file), 'hlsl');
};

/**
 * A raw string that says it holds HLSL, which clang-format lays out by
 * the same word (`RawStringFormats` of the project's `.clang-format`).
 */
const RAW_HLSL = /^(?:u8|[LuU])?R"hlsl\(([\s\S]*)\)hlsl"$/u;

/**
 * A raw string that says nothing of what it holds and reads as statements: it starts with a word, a directive or a
 * comment, where a document in JSON or XML starts with a mark, and ends as a statement or a block does.
 */
const RAW_STATEMENTS = /^(?:u8|[LuU])?R"(?!hlsl\()[^\s()\\]{0,16}\((\s*[A-Za-z#/][\s\S]*[;}]\s*)\)[^\s()\\]{0,16}"$/u;

/**
 * A plain string of one line or more, each closed with `\n`.
 */
const PLAIN_STRING = /^"([\s\S]*)"$/u;

/**
 * How a statement or directive of a material's HLSL starts: what tells it from prose, which may end in `;` as well.
 */
const HLSL_START = /^(?:#if|return\b|(?:const )?(?:float|int|uint|bool)[234]? \w|(?:const )?[A-Z][\w.]*(?:\[[^\]]*\])? (?:[A-Z]\w*(?:;| = )|[-+*/]?= ))/u;

/**
 * A placeholder of a printed text, which stands for a number or a name, as `printf` reads one: with its flags, width,
 * precision and length, and `%%`, which stands for a `%`. A lower-case word after a `%` (`%float(Bars)`), a hexadecimal
 * number and one with an exponent are what a remainder divides by.
 */
const PLACEHOLDER = /%(?:%|(?!0x)[-+#0]*(?:\d+|\*)?(?:\.(?:\d+|\*))?(?:hh?|ll?|[jtz])?(?:[acdfgiopsux](?![a-z])|e(?![-+\da-z])|X(?!\w)))/gu;

/**
 * What a plain string says as the shader compiler reads it: its line breaks as such, and a name for each placeholder.
 */
const unescaped = (text: string) => {
  return pipe(text, String.replaceAll('\\n', '\n'), String.replaceAll('%%', '%'), String.replaceAll(PLACEHOLDER, 'Printed'));
};

/**
 * Whether what a plain string says is HLSL: every line a statement or
 * a directive, the first one of a kind that prose does not start with.
 */
const saysHlsl = (text: string) => {
  const lines = pipe(text, String.split('\n'), Array.filter(String.isNonEmpty));

  return (
    HLSL_START.test(text) &&
    Array.every(lines, (line) => {
      return String.startsWith(line, '#') || String.endsWith(line, ';');
    })
  );
};

/**
 * What stands between the marks of a string, none for a string of another form.
 */
const between = (marks: RegExp) => {
  return (text: string) => {
    return Option.flatMap(String.match(text, marks), Array.get(1));
  };
};

/**
 * The HLSL a token of the C++ holds, none where it holds another text or is no string.
 */
const heldBy = (file: string) => {
  return ({ kind, line, text }: SourceToken): readonly HlslText[] => {
    if (kind !== 'literal') {
      return [];
    }

    /**
     * The text a string of a form holds.
     */
    const heldAs = (form: HlslText['kind']) => {
      return (held: string): HlslText => {
        return {
          file,
          kind: form,
          line,
          source: sourceOf('Held.ush', held),
        };
      };
    };

    const raw = Option.map(between(RAW_HLSL)(text), heldAs('raw'));
    const unmarked = Option.map(between(RAW_STATEMENTS)(text), heldAs('unmarked'));
    const plain = pipe(text, between(PLAIN_STRING), Option.map(unescaped), Option.filter(saysHlsl), Option.map(heldAs('string')));

    return Array.getSomes([raw, unmarked, plain]);
  };
};

/**
 * The HLSL of a file: a shader as a whole, the texts of a C++ source or header, and nothing of any other file.
 */
export const hlslTexts = (file: string, text: string): readonly HlslText[] => {
  if (isShader(file)) {
    return [
      {
        file,
        kind: 'file',
        line: 1,
        source: sourceOf(file, text),
      },
    ];
  }

  if (!Option.contains(languageOf(file), 'cpp')) {
    return [];
  }

  return Array.flatMap(tokensIn(text, 'cpp'), heldBy(file));
};

/**
 * The line of its file a token of an HLSL text stands on: for a plain
 * string, whose lines the file has none of, the line of the string.
 */
export const lineIn = ({ kind, line }: HlslText, token: SourceToken) => {
  if (kind !== 'string') {
    return line + token.line - 1;
  }

  return line;
};

/**
 * A placeholder in an HLSL text, with the token it starts or, in a directive, stands in.
 */
interface Placeholder {
  /**
   * The offset past its last character.
   */
  readonly end: number;
  /**
   * The offset of its first character.
   */
  readonly start: number;
  readonly text: string;
  readonly token: SourceToken;
}

/**
 * The token of an HLSL text's code or directives at an offset,
 * none in a comment and in a string, whose text no tool lays out.
 */
const laidOutTokenAt = ({ code, directives }: SourceText, offset: number): Option.Option<SourceToken> => {
  const token = Array.findFirst([...code, ...directives], ({ end, start }) => {
    return start <= offset && offset < end;
  });

  return Option.filter(token, ({ kind }) => {
    return kind !== 'literal';
  });
};

/**
 * The placeholders in the code and the directives of a raw text, in its order. A shader
 * has none, since nothing prints it, and a plain string holds a name in place of each.
 */
export const placeholdersIn = ({ kind, source }: HlslText): readonly Placeholder[] => {
  if (!Array.contains(['raw', 'unmarked'], kind)) {
    return [];
  }

  const found = pipe(source.text, String.matchAll(PLACEHOLDER), Array.fromIterable);

  return Array.filterMap(found, ({ 0: text, index: start = 0 }) => {
    const placeholder = Option.map(laidOutTokenAt(source, start), (token): Placeholder => {
      return {
        end: start + String.length(text),
        start,
        text,
        token,
      };
    });

    return Result.fromOption(placeholder, Function.constVoid);
  });
};
