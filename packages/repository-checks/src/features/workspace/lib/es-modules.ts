import { Array, Option, pipe, String } from 'effect';

/**
 * A CommonJS construct a line can hold: what a finding calls it, its ES module form, the pattern that finds it in code,
 * and the pattern that finds it in a document's inline code, where prose may name a construct to say it is banned:
 * there only a call or a command with an argument counts (`require('x')`, `node -p 1`), and a construct that is only
 * named (`module.exports`, a `.cjs` file) has none.
 */
interface Construct {
  readonly fix: string;
  readonly inline: Option.Option<RegExp>;
  readonly name: string;
  readonly pattern: RegExp;
}

/**
 * The CommonJS constructs, in the order a line's findings are listed. `__require(` of a bundler's output is no
 * `require(` call, since the word starts before it.
 */
const CONSTRUCTS: readonly Construct[] = [
  {
    fix: "Run `node --input-type=module -e 'console.log(…)'`: `node -p` has no module form.",
    inline: Option.some(/\bnode\s+(?:-p|--print)\s+\S/u),
    name: 'node -p',
    pattern: /\bnode\s+(?:-p|--print)\b/u,
  },
  {
    fix: "Import it (`import … from '…'`, or `await import('…')`); resolve a path with `import.meta.resolve('…')`.",
    inline: Option.some(/\brequire(?:\.resolve)?\s*\(\s*['"`]/u),
    name: 'require(…)',
    pattern: /\brequire(?:\.resolve)?\s*\(/u,
  },
  {
    fix: 'Export with `export` or `export default`.',
    inline: Option.none(),
    name: 'module.exports',
    pattern: /\bmodule\.exports\b/u,
  },
  {
    fix: 'Name an ES module `.mjs`, or write it as `.ts` inside a workspace package.',
    inline: Option.none(),
    name: '.cjs',
    pattern: /\.cjs\b/u,
  },
];

/**
 * The file names whose every line is code: shell scripts, workflows and other YAML, JavaScript modules and package
 * manifests, whose scripts are command lines. TypeScript is left to lint, which already reports CommonJS in it.
 */
const CODE_FILE = /(?:\.sh|\.ya?ml|\.m?js|(?:^|\/)package\.json)$/u;

/**
 * The file names of documents, whose code blocks are code and whose inline code is read for calls and commands.
 */
const DOCUMENT_FILE = /\.mdx?$/u;

/**
 * The start of a code fence, which opens or closes a code block.
 */
const FENCE = /^\s*(?:```|~~~)/u;

/**
 * A span of inline code on one line of a document.
 */
const INLINE_CODE = /`([^`\n]+)`/gu;

/**
 * One CommonJS construct on one line of a file, numbered from 1, with its ES module form.
 */
export interface CommonJsLine {
  readonly construct: string;
  readonly fix: string;
  readonly line: number;
}

/**
 * Whether a file is a CommonJS module by its extension.
 */
export const isCommonJsModule = String.endsWith('.cjs');

/**
 * The constructs a line of code holds.
 */
const codeConstructs = (code: string): readonly Construct[] => {
  return Array.filter(CONSTRUCTS, ({ pattern }) => {
    return pattern.test(code);
  });
};

/**
 * The constructs the inline code of a prose line runs. Each span is read on its own, so a span that only names
 * `node -p` does not take the next span for its argument.
 */
const inlineConstructs = (text: string): readonly Construct[] => {
  const spans = pipe(
    String.matchAll(text, INLINE_CODE),
    Array.fromIterable,
    Array.map(([, code]) => {
      return Option.fromNullishOr(code);
    }),
    Array.getSomes,
  );

  return Array.filter(CONSTRUCTS, ({ inline }) => {
    return Option.exists(inline, (pattern) => {
      return Array.some(spans, (span) => {
        return pattern.test(span);
      });
    });
  });
};

/**
 * The findings of one line, numbered from 1.
 */
const lineFindings = (line: number, constructs: readonly Construct[]): readonly CommonJsLine[] => {
  return Array.map(constructs, ({ fix, name }) => {
    return {
      construct: name,
      fix,
      line,
    };
  });
};

/**
 * Where the reading of a document stands after a line: inside a code block or not, and the findings so far.
 */
interface Reading {
  readonly found: readonly CommonJsLine[];
  readonly inFence: boolean;
}

/**
 * Reads one line of a document: a fence opens or closes a code block, a line inside one is read as code, and a line
 * outside one for what its inline code runs.
 */
const readDocumentLine = (reading: Reading, text: string, line: number): Reading => {
  if (FENCE.test(text)) {
    return {
      ...reading,
      inFence: !reading.inFence,
    };
  }

  const constructs = reading.inFence ? codeConstructs(text) : inlineConstructs(text);

  return {
    ...reading,
    found: Array.appendAll(reading.found, lineFindings(line, constructs)),
  };
};

/**
 * The findings of a document's lines.
 */
const documentLines = (text: string): readonly CommonJsLine[] => {
  const start: Reading = {
    found: [],
    inFence: false,
  };

  return Array.reduce(String.split(text, '\n'), start, (reading, line, index) => {
    return readDocumentLine(reading, line, index + 1);
  }).found;
};

/**
 * The findings of a file whose every line is code.
 */
const codeLines = (text: string): readonly CommonJsLine[] => {
  return Array.flatMap(String.split(text, '\n'), (line, index) => {
    return lineFindings(index + 1, codeConstructs(line));
  });
};

/**
 * The CommonJS constructs of a file, by line: every construct on every line of a script, a workflow, a JavaScript
 * module or a manifest; in a Markdown or MDX document, every construct inside a code block and the calls and commands
 * of its inline code; none in any other file.
 */
export const commonJsLines = (path: string, text: string): readonly CommonJsLine[] => {
  if (CODE_FILE.test(path)) {
    return codeLines(text);
  }

  if (DOCUMENT_FILE.test(path)) {
    return documentLines(text);
  }

  return [];
};
