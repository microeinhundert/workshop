import { Array, Option, Record, String } from 'effect';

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
  const letters = String.replaceAll(/[^\p{L}\p{N}_\-\s]/gu, '')(lower);

  return String.replaceAll(/\s/gu, '-')(letters);
};

/**
 * Extracts one capture from each regular-expression match without unsafe indexed access.
 */
const captures = (source: string, pattern: RegExp) => {
  return Array.getSomes(
    Array.map(Array.fromIterable(String.matchAll(pattern)(source)), (match) => {
      return Array.get(match, 1);
    }),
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
  const titles = captures(source, /^#{1,6}\s+(.+?)\s*#*$/gmu);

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
 * Reads inline file/section links and ATX headings from supported skill Markdown.
 */
export const markdownDocument = (file: string, text: string): MarkdownDocument => {
  const source = String.replaceAll(/^(`{3,}|~{3,}).*\n[\s\S]*?^\1\s*$/gmu, '')(text);

  return {
    anchors: headingAnchors(source),
    file,
    links: captures(source, /\[[^\]\n]*\]\(([^\s)]+)\)/gu),
  };
};
