import { Array, Effect, Function, pipe, Schema, String } from 'effect';

/**
 * A page the build writes into `content/docs/`: its path below that folder and its text.
 */
export interface GeneratedPage {
  readonly file: string;
  readonly text: string;
}

/**
 * Writes a JSON value as text indented by two spaces.
 */
export const encodeJson = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Json, {
    space: 2,
  }),
);

/**
 * Text outside code spans as MDX reads it literally: braces would open an expression and `<` a component.
 */
const escapeProse = (text: string) => {
  return pipe(text, String.replaceAll('\\', '\\\\'), String.replaceAll('{', '\\{'), String.replaceAll('}', '\\}'), String.replaceAll('<', '&lt;'));
};

/**
 * Text as MDX shows it: what lies outside code spans escaped, the code spans as they are.
 */
export const mdxText = (text: string) => {
  return pipe(
    String.split(text, '`'),
    Array.map((part, index) => {
      if (index % 2 === 1) {
        return part;
      }

      return escapeProse(part);
    }),
    Array.join('`'),
  );
};

/**
 * Text as a cell of a Markdown table shows it: escaped as {@link mdxText}, its pipes escaped too, and empty as a dash.
 */
export const tableCell = (text: string) => {
  if (String.isEmpty(text)) {
    return '—';
  }

  return pipe(mdxText(text), String.replaceAll('|', '\\|'));
};

/**
 * A line of a Markdown table: its cells between pipes.
 */
const tableLine = (cells: readonly string[]) => {
  return `| ${Array.join(cells, ' | ')} |`;
};

/**
 * A Markdown table with the given header and rows.
 */
export const table = (header: readonly string[], rows: readonly (readonly string[])[]) => {
  return Array.join([tableLine(header), tableLine(Array.map(header, Function.constant('---'))), ...Array.map(rows, tableLine)], '\n');
};

/**
 * A fenced code block in the given language, its fence longer than any run of backticks in the code.
 */
export const codeBlock = (language: string, code: string) => {
  const fence = pipe(code, String.includes('```')) ? '````' : '```';

  return `${fence}${language}\n${code}\n${fence}`;
};

/**
 * A JSON value as a fenced JSON code block.
 */
export const jsonBlock = Effect.fn('jsonBlock')(function* (value: Schema.Json) {
  const text = yield* encodeJson(value);

  return codeBlock('json', text);
});

/**
 * Inline code: the text in backticks.
 */
export const inlineCode = (text: string) => {
  return `\`${text}\``;
};

/**
 * A page's front matter: its title and description, each a JSON string, which YAML reads as it is.
 */
export const frontMatter = Effect.fn('frontMatter')(function* (title: string, description: string) {
  const encodedTitle = yield* encodeJson(title);
  const encodedDescription = yield* encodeJson(description);

  return `---\ntitle: ${encodedTitle}\ndescription: ${encodedDescription}\n---`;
});

/**
 * A page from its front matter and its blocks, separated by blank lines.
 */
export const pageText = (header: string, blocks: readonly string[]) => {
  return `${Array.join([header, ...blocks], '\n\n')}\n`;
};
