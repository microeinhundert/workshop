import { infoLanguage, isKnownLanguage } from '@microeinhundert/docs/shared/model/code-languages.ts';
import { Array, Option, pipe, Result, String } from 'effect';

/**
 * The opening fence of a fenced code block and its language.
 */
const FENCE_LANGUAGE = /^`{3,}(?<language>[A-Za-z]+)/gmu;

/**
 * An `<include>` of fumadocs: the path of the file a page embeds, as a code block for a code file.
 */
const INCLUDE = /<include[^>]*>(?<file>[^<]+)<\/include>/gu;

/**
 * An `<include>` with its attributes, for the language of the code block it becomes.
 */
const INCLUDE_WITH_ATTRIBUTES = /<include(?<attributes>[^>]*)>(?<file>[^<]+)<\/include>/gu;

/**
 * The `lang` attribute of an `<include>`, which names the language of a file without a telling extension.
 */
const LANG_ATTRIBUTE = /\blang=["'](?<language>[^"']*)["']/u;

/**
 * The extension of a file's name, after its last dot; none for a name without one.
 */
const FILE_EXTENSION = /\.(?<extension>[^./]+)$/u;

/**
 * The extensions of the files fumadocs embeds as content, not as a code block.
 */
const CONTENT_EXTENSIONS = ['md', 'mdx'];

/**
 * A line that opens or closes a fenced code block: its fence and the info string after it.
 */
const FENCE_LINE = /^\s*(?<fence>`{3,}|~{3,})(?<info>.*)$/u;

/**
 * Where a page's lines stand while they are read: the fence of the open code block, if any, and the languages of the
 * blocks opened so far.
 */
interface FenceScan {
  readonly languages: readonly string[];
  readonly open: Option.Option<string>;
}

/**
 * The scan before the first line: no block open, none seen.
 */
const NO_FENCE: FenceScan = {
  languages: [],
  open: Option.none(),
};

/**
 * The scan one line further: a fence line outside a block opens one with its language, a fence of the same kind and
 * at least the same length with nothing after it closes the open one, and any other line leaves the scan as it is.
 */
const scanLine = (scan: FenceScan, line: string): FenceScan => {
  const groups = FENCE_LINE.exec(line)?.groups;
  const marks = groups?.fence ?? '';
  const info = groups?.info ?? '';

  if (String.isEmpty(marks)) {
    return scan;
  }

  return Option.match(scan.open, {
    onNone: (): FenceScan => {
      return {
        languages: [...scan.languages, infoLanguage(info)],
        open: Option.some(marks),
      };
    },
    onSome: (open): FenceScan => {
      if (!pipe(marks, String.startsWith(open)) || String.isNonEmpty(String.trim(info))) {
        return scan;
      }

      return {
        languages: scan.languages,
        open: Option.none(),
      };
    },
  });
};

/**
 * The language of the code block an `<include>` becomes: its `lang`, else the extension of the file, else none (an
 * empty string); a Markdown file is embedded as content, not as a code block, so it has none.
 */
const includeLanguage = (attributes: string, file: string): readonly string[] => {
  const extension = FILE_EXTENSION.exec(String.trim(file))?.groups?.extension ?? '';

  if (Array.contains(CONTENT_EXTENSIONS, extension)) {
    return [];
  }

  return [LANG_ATTRIBUTE.exec(attributes)?.groups?.language ?? extension];
};

/**
 * The language of every code block of a page, fenced or embedded with `<include>` (fenced first): an empty string for a
 * block that names none.
 */
export const codeBlockLanguages = (text: string): readonly string[] => {
  const fenced = Array.reduce(String.split(text, '\n'), NO_FENCE, scanLine).languages;

  const embedded = pipe(
    text,
    String.matchAll(INCLUDE_WITH_ATTRIBUTES),
    Array.fromIterable,
    Array.flatMap((match) => {
      return includeLanguage(match.groups?.attributes ?? '', match.groups?.file ?? '');
    }),
  );

  return [...fenced, ...embedded];
};

/**
 * The code blocks of a page that name no language the docs know, each named by its language, or `(none)` for one that
 * names none: every block names its language explicitly, `text` for prose and plain output.
 */
export const blocksWithoutKnownLanguage = (text: string): readonly string[] => {
  return Array.filterMap(codeBlockLanguages(text), (language) => {
    if (isKnownLanguage(language)) {
      return Result.failVoid;
    }

    if (String.isEmpty(language)) {
      return Result.succeed('(none)');
    }

    return Result.succeed(language);
  });
};

/**
 * The languages of code a page must not write inline: TypeScript, JavaScript and JSON, which a page embeds from a
 * file the type check covers instead.
 */
const CHECKED_LANGUAGES = ['javascript', 'js', 'json', 'jsonc', 'jsx', 'ts', 'tsx', 'typescript'];

/**
 * The values of a named group of every match of a pattern in a text.
 */
const groupValues = (text: string, pattern: RegExp, group: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.[group]));
    }),
  );
};

/**
 * The languages of the code blocks a page writes inline that a type check would have to cover: each must come from a
 * file with `<include>` instead, so the examples are type-checked.
 */
export const inlineCheckedExamples = (text: string): readonly string[] => {
  return Array.filter(groupValues(text, FENCE_LANGUAGE, 'language'), (language) => {
    return Array.contains(CHECKED_LANGUAGES, String.toLowerCase(language));
  });
};

/**
 * The files a page embeds with `<include>`, as it names them, relative to the page.
 */
export const includedFiles = (text: string): readonly string[] => {
  return Array.map(groupValues(text, INCLUDE, 'file'), String.trim);
};
