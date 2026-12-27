import { Array, pipe, Record } from 'effect';

/**
 * The colours of a page in one scheme.
 */
export interface SiteColors {
  /**
   * What a reader can follow, and the focus.
   */
  readonly accent: string;
  /**
   * The edge of something to type in or to press.
   */
  readonly edge: string;
  /**
   * What is read.
   */
  readonly ink: string;
  /**
   * What is read second.
   */
  readonly muted: string;
  /**
   * The ground of a page.
   */
  readonly paper: string;
  /**
   * A line between two things, which nothing depends on.
   */
  readonly rule: string;
  /**
   * The ground of what the pointer is on, or of what is chosen.
   */
  readonly tint: string;
}

/**
 * The colours of a page in both schemes.
 */
interface SiteSchemes {
  readonly dark: SiteColors;
  readonly light: SiteColors;
}

/**
 * The colours of the repository's own pages, ink on warm paper, in a light and in a dark scheme.
 */
export const SITE_COLORS: SiteSchemes = {
  dark: {
    accent: '#9db0ff',
    edge: '#6c6f77',
    ink: '#edece7',
    muted: '#a4a6ad',
    paper: '#111215',
    rule: '#2b2d33',
    tint: '#1f2126',
  },
  light: {
    accent: '#2a46b0',
    edge: '#85868a',
    ink: '#16171b',
    muted: '#55585f',
    paper: '#f7f6f2',
    rule: '#d8d5cb',
    tint: '#ecebe4',
  },
};

/**
 * The colours of a scheme as custom properties, by their names.
 */
const properties = (colors: SiteColors): string => {
  return pipe(
    Record.toEntries({
      ...colors,
    }),
    Array.map(([name, color]) => {
      return `--${name}: ${color};`;
    }),
    Array.join(' '),
  );
};

/**
 * The stylesheet that gives a page the colours, `--paper` and so on, in the scheme the reader's system has.
 */
export const siteColorStyles = `:root { color-scheme: light dark; ${properties(SITE_COLORS.light)} } @media (prefers-color-scheme: dark) { :root { ${properties(SITE_COLORS.dark)} } }`;
