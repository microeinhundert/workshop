import { LookupTable } from '@microeinhundert/effect-kit';
import type { CommentLanguage, SourceComment } from '@microeinhundert/oxlint-config/suppression-comments';
import { Array, Function, Option, pipe, Result, String, Tuple } from 'effect';
import { type ParserOptions, parseSync } from 'oxc-parser';

/**
 * How the comments of a kind of file are found: the language they are read in, the names of the files, and what stands
 * between a comment's marks, the group `block` for a block and `line` for a line. The pattern also finds what no
 * comment opens in, a string or a document's code, so a mark inside it is passed over.
 */
interface CommentSyntax {
  readonly files: RegExp;
  readonly language: CommentLanguage;
  readonly pattern: RegExp;
}

/**
 * The kinds of files a tool of the repository reads, beside TypeScript and JavaScript.
 */
const SYNTAXES: readonly CommentSyntax[] = [
  // An MDX page's comments are blocks in an expression.
  {
    files: /\.(?:html|mdx?)$/u,
    language: 'document',
    pattern: /^(?<fence> *(?:```+|~~~+))[^]*?^\k<fence>|`[^`\n]+`|(?:<!--|\{\/\*)(?<block>[^]*?)(?:-->|\*\/\})/gmu,
  },
  {
    files: /\.(?:c|cpp|cs|h|hpp|mm|usf|ush)$/u,
    language: 'native',
    pattern: /R"(?<mark>[^()\s\\]*)\([^]*?\)\k<mark>"|"(?:\\.|[^"\\\n])*"|'(?:\\[^\n]*?|[^'\\\n])'|\/\*(?<block>[^]*?)\*\/|\/\/(?<line>[^\n]*)/gu,
  },
  {
    files: /\.(?:sh|toml|ya?ml)$/u,
    language: 'shell',
    pattern: /(?<=^|\s)#(?<line>[^\n]*)/gmu,
  },
  {
    files: /\.(?:css|json|json5|jsonc)$/u,
    language: 'style',
    pattern: /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*(?<block>[^]*?)\*\/|\/\/(?<line>[^\n]*)/gu,
  },
];

/**
 * The names of TypeScript and JavaScript files.
 */
const SCRIPT_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/u;

/**
 * The code in a document that the formatter lays out, with its
 * language: what a fence holds, and the front matter, which is YAML.
 */
const EMBEDDED_CODE = /^(?<fence> *(?:```+|~~~+))(?<name>\w*)[^\n]*\n(?<code>[^]*?)^\k<fence>|(?<![^])---\n(?<matter>[^]*?)^---$/gmu;

/**
 * The kind of file whose comments the code of a fence has, by
 * the language the fence names: those the formatter lays out.
 */
const FENCE_EXTENSIONS = LookupTable.make({
  css: 'css',
  html: 'html',
  javascript: 'js',
  js: 'js',
  json: 'json',
  json5: 'json5',
  jsonc: 'jsonc',
  jsx: 'jsx',
  scss: 'css',
  toml: 'toml',
  ts: 'ts',
  tsx: 'tsx',
  typescript: 'ts',
  yaml: 'yaml',
  yml: 'yml',
});

/**
 * A comment's text and whether it is a block, from an offset of its file to another.
 */
interface FoundComment {
  readonly end: number;
  readonly isBlock: boolean;
  readonly start: number;
  readonly text: string;
}

/**
 * How many line breaks a part of a text holds.
 */
const breaksIn = (text: string, start: number, end: number): number => {
  return pipe(text, String.slice(start, end), String.split('\n'), Array.length) - 1;
};

/**
 * The comments found in a text, in their order, with the lines they are on.
 * Each line is counted on from the comment before, so a long file is read once.
 */
const placed = (text: string, comments: readonly FoundComment[], firstLine: number): readonly SourceComment[] => {
  const start = {
    line: firstLine,
    offset: 0,
  };

  const [, sourceComments] = Array.mapAccum(comments, start, ({ line, offset }, comment) => {
    const first = line + breaksIn(text, offset, comment.start);

    const next = {
      line: first,
      offset: comment.start,
    };

    return Tuple.make(next, {
      firstLine: first,
      isBlock: comment.isBlock,
      lastLine: first + breaksIn(text, comment.start, comment.end),
      text: comment.text,
    });
  });

  return sourceComments;
};

/**
 * The comment a match of a syntax's pattern holds, or none where it found a string or code.
 */
const foundComment = ({ 0: found, groups, index = 0 }: RegExpMatchArray): Option.Option<FoundComment> => {
  const block = Option.fromUndefinedOr(groups?.block);

  const inside = Option.orElse(block, () => {
    return Option.fromUndefinedOr(groups?.line);
  });

  return Option.map(inside, (inner) => {
    return {
      end: index + String.length(found),
      isBlock: Option.isSome(block),
      start: index,
      text: inner,
    };
  });
};

/**
 * Comments of a file that are read in one language.
 */
export interface FileComments {
  readonly comments: readonly SourceComment[];
  /**
   * Whether these are all the comments there are: a script that does not parse gives none.
   */
  readonly isWhole: boolean;
  readonly language: CommentLanguage;
}

/**
 * The comments of a TypeScript or JavaScript file, as Oxlint's parser reads them. A `.js` file may hold JSX too.
 */
const scriptComments = (path: string, text: string, firstLine: number): FileComments => {
  const options: ParserOptions = /\.[cm]?js$/u.test(path)
    ? {
        lang: 'jsx',
      }
    : {};

  const { comments, errors } = parseSync(path, text, options);

  const found = Array.map(comments, ({ end, start, type, value }) => {
    return {
      end,
      isBlock: type === 'Block',
      start,
      text: value,
    };
  });

  return {
    comments: placed(text, found, firstLine),
    isWhole: Array.isReadonlyArrayEmpty(errors),
    language: 'script',
  };
};

/**
 * The comments of a file by its name, or none for a file no tool of the repository reads.
 */
const commentsIn = (path: string, text: string, firstLine: number): Option.Option<FileComments> => {
  if (SCRIPT_FILE.test(path)) {
    return Option.some(scriptComments(path, text, firstLine));
  }

  const syntax = Array.findFirst(SYNTAXES, ({ files }) => {
    return files.test(path);
  });

  return Option.map(syntax, ({ language, pattern }) => {
    const found = pipe(
      String.matchAll(text, pattern),
      Array.fromIterable,
      Array.filterMap((match) => {
        return Result.fromOption(foundComment(match), Function.constVoid);
      }),
    );

    return {
      comments: placed(text, found, firstLine),
      isWhole: true,
      language,
    };
  });
};

/**
 * The comments of the code in a document, read as a stylesheet's are, since the formatter is the one tool that reads
 * it. It leaves alone what the formatter does: another document, a shell script and code that does not parse.
 */
const embeddedComments = (text: string): readonly FileComments[] => {
  return pipe(
    String.matchAll(text, EMBEDDED_CODE),
    Array.fromIterable,
    Array.filterMap(({ groups, index = 0 }) => {
      const name = groups?.name ?? 'yaml';
      const code = groups?.code ?? groups?.matter ?? '';

      // The code starts on the line below the mark that opens it.
      const comments = Option.flatMap(FENCE_EXTENSIONS.lookup(name), (extension) => {
        return commentsIn(`code.${extension}`, code, breaksIn(text, 0, index) + 2);
      });

      return Result.fromOption(
        Option.map(comments, (read): FileComments => {
          return {
            comments: read.comments,
            isWhole: true,
            language: 'style',
          };
        }),
        Function.constVoid,
      );
    }),
  );
};

/**
 * The comments of a file, by the language they are read in: those of the file,
 * and of a document's code; none for a file no tool of the repository reads.
 */
export const commentsOf = (path: string, text: string): readonly FileComments[] => {
  const own = Option.toArray(commentsIn(path, text, 1));

  const isDocument = Array.some(own, ({ language }) => {
    return language === 'document';
  });

  if (!isDocument) {
    return own;
  }

  return Array.appendAll(own, embeddedComments(text));
};
