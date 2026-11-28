import { Array, Option, pipe, Record, String } from 'effect';

/**
 * The local Markdown structure needed by reference validation, excluding fenced examples.
 */
export interface MarkdownDocument {
  readonly anchors: readonly string[];
  readonly file: string;
  readonly links: readonly string[];
}

/**
 * Converts a heading into its GitHub-style anchor base.
 */
const headingSlug = (title: string) => {
  const lower = String.toLowerCase(title);
  const letters = pipe(lower, String.replaceAll(/[^\p{L}\p{N}_\-\s]/gu, ''));

  return pipe(letters, String.replaceAll(/\s/gu, '-'));
};

/**
 * Extracts one capture from each regular-expression match without unsafe indexed access.
 */
const captures = (source: string, pattern: RegExp) => {
  return pipe(
    source,
    String.matchAll(pattern),
    Array.fromIterable,
    Array.map((match) => {
      return Array.get(match, 1);
    }),
    Array.getSomes,
  );
};

/**
 * One heading's anchor, with a suffix only after its first occurrence.
 */
const numberedAnchor = (slug: string, count: number) => {
  if (count === 0) {
    return slug;
  }

  return `${slug}-${count}`;
};

/**
 * Numbers repeated headings, keeping the first occurrence's anchor unsuffixed.
 */
const headingAnchors = (source: string) => {
  const titles = captures(source, /^#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/gmu);

  return Array.reduce(
    titles,
    {
      anchors: Array.empty<string>(),
      counts: Record.empty<string, number>(),
    },
    (state, title) => {
      const slug = headingSlug(title);

      const count = Option.getOrElse(Record.get(state.counts, slug), () => {
        return 0;
      });

      return {
        anchors: Array.append(state.anchors, numberedAnchor(slug, count)),
        counts: Record.set(state.counts, slug, count + 1),
      };
    },
  ).anchors;
};

/**
 * Removes fenced code blocks, whose closing fence repeats the opening character at least as many times.
 */
const withoutFences = (text: string) => {
  return pipe(text, String.replaceAll(/^(`{3,})[^\n]*\n[\s\S]*?^\1`*[ \t]*$|^(~{3,})[^\n]*\n[\s\S]*?^\2~*[ \t]*$/gmu, ''));
};

/**
 * Removes inline code spans, whose bracketed examples are not links.
 */
const withoutCodeSpans = (text: string) => {
  return pipe(text, String.replaceAll(/(`+)[^\n]*?\1/gu, ''));
};

/**
 * Reads inline file/section links and ATX headings from supported skill Markdown.
 */
export const markdownDocument = (file: string, text: string): MarkdownDocument => {
  const source = withoutFences(text);

  return {
    anchors: headingAnchors(source),
    file,
    links: captures(withoutCodeSpans(source), /\[[^\]\n]*\]\(([^\s)]+)\)/gu),
  };
};
