import { Array } from 'effect';

/**
 * The folder below the deployment's root that holds the typeface its pages are set in, with its license: the shell's
 * `src/app/fonts/`, which its own pages load too.
 */
export const FONTS_FOLDER = 'fonts';

/**
 * The typeface's file for Latin text, which every page uses first and so preloads.
 */
export const LATIN_FONT_FILE = 'schibsted-grotesk-latin.woff2';

/**
 * The typeface's files, one per subset of Unicode, each serving every weight: Schibsted Grotesk, under the SIL Open Font
 * License 1.1 (`OFL.txt` beside them).
 */
const FONT_FILES = [
  {
    file: LATIN_FONT_FILE,
    range: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
  },
  {
    file: 'schibsted-grotesk-latin-ext.woff2',
    range: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
  },
];

/**
 * The `@font-face` rules of the typeface, its files below the deployment's base path.
 */
export const fontFaces = (basePath: string) => {
  return Array.join(
    Array.map(FONT_FILES, ({ file, range }) => {
      return `@font-face { font-family: "Schibsted Grotesk"; font-style: normal; font-weight: 400 700; font-display: swap; src: url("${basePath}${FONTS_FOLDER}/${file}") format("woff2"); unicode-range: ${range}; }`;
    }),
    '\n',
  );
};

/**
 * The look of the pages the assembler writes, an editorial index: one typeface, ink on warm paper, hairline rules
 * between the entries and one accent for what a reader can follow. Every text colour keeps at least 4.5:1 against the
 * paper (WCAG AA) in the light and the dark scheme; the pages follow the reader's system.
 */
export const STYLE = `
  :root {
    color-scheme: light dark;
    --paper: #f7f6f2;
    --ink: #16171b;
    --muted: #55585f;
    --rule: #d8d5cb;
    --strong-rule: #16171b;
    --accent: #2a46b0;
    --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
    --sans: "Schibsted Grotesk", ui-sans-serif, system-ui, sans-serif;
    --mono: ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --paper: #111215;
      --ink: #edece7;
      --muted: #a4a6ad;
      --rule: #2b2d33;
      --strong-rule: #edece7;
      --accent: #9db0ff;
    }
  }
  *, *::before, *::after { box-sizing: border-box; }
  html { background: var(--paper); -webkit-text-size-adjust: 100%; }
  body {
    margin: 0;
    font-family: var(--sans);
    font-size: 1.0625rem;
    line-height: 1.55;
    color: var(--ink);
    background: var(--paper);
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
  }
  ::selection { background: var(--accent); color: var(--paper); }
  a { color: inherit; text-decoration-thickness: 1px; text-underline-offset: 0.22em; }
  a:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 4px; }
  .frame {
    display: flex;
    flex-direction: column;
    gap: clamp(3.5rem, 9vw, 6.5rem);
    min-height: 100vh;
    max-width: 68rem;
    margin: 0 auto;
    padding: clamp(3.5rem, 10vw, 8rem) clamp(1.25rem, 5vw, 3rem) 2.5rem;
  }
  main { display: flex; flex-direction: column; gap: clamp(3.5rem, 9vw, 6.5rem); }
  h1 {
    margin: 0;
    font-size: clamp(2.25rem, 11vw, 6rem);
    font-weight: 600;
    line-height: 0.95;
    letter-spacing: -0.035em;
    text-wrap: balance;
  }
  .lead { max-width: 34ch; margin: 1.5rem 0 0; font-size: clamp(1.1875rem, 2.4vw, 1.4375rem); line-height: 1.4; color: var(--muted); text-wrap: pretty; }
  .index-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: 0.875rem;
    border-bottom: 1.5px solid var(--strong-rule);
  }
  h2 { margin: 0; font-size: 1rem; font-weight: 600; letter-spacing: -0.005em; }
  .count { font-size: 0.9375rem; color: var(--muted); font-variant-numeric: tabular-nums; }
  .index { margin: 0; padding: 0; list-style: none; }
  .project {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    row-gap: 1.125rem;
    padding: clamp(2rem, 5vw, 3rem) 0;
    border-bottom: 1px solid var(--rule);
  }
  .project::after {
    content: "";
    position: absolute;
    inset: auto 0 -1px;
    height: 1.5px;
    background: var(--accent);
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 480ms var(--ease-out);
  }
  .project:has(.entry:hover)::after, .project:has(.entry:focus-visible)::after { transform: scaleX(1); }
  .entry {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.75rem 2rem;
    text-decoration: none;
  }
  .entry:focus-visible { outline-offset: 8px; }
  h3 {
    grid-column: 1;
    margin: 0;
    font-size: clamp(1.5rem, 3.4vw, 2rem);
    font-weight: 560;
    line-height: 1.1;
    letter-spacing: -0.025em;
    overflow-wrap: anywhere;
    transition: color 240ms var(--ease-out);
  }
  .entry:hover h3, .entry:focus-visible h3 { color: var(--accent); }
  .entry p { grid-column: 1 / -1; max-width: 58ch; margin: 0; line-height: 1.6; color: var(--muted); text-wrap: pretty; }
  .arrow {
    grid-column: 2;
    grid-row: 1;
    align-self: start;
    margin-top: 0.375rem;
    width: 1.375rem;
    height: 1.375rem;
    color: var(--accent);
    transition: transform 320ms var(--ease-out);
  }
  .entry:hover .arrow, .entry:focus-visible .arrow { transform: translateX(0.375rem); }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin: 0;
    font-family: var(--mono);
    font-size: 0.8125rem;
    color: var(--muted);
  }
  .meta span, .meta a { display: inline-flex; align-items: center; min-height: 1.5rem; }
  .meta a { color: var(--accent); }
  @media (min-width: 48rem) {
    .project, .entry { grid-template-columns: minmax(11rem, 17rem) minmax(0, 1fr) auto; column-gap: 3rem; }
    .entry { grid-column: 1 / -1; grid-template-columns: subgrid; }
    .entry p { grid-column: 2; grid-row: 1; }
    .entry .arrow { grid-column: 3; }
    .meta { grid-column: 2; }
  }
  .back-line { margin: 2.5rem 0 0; }
  .back { display: inline-flex; align-items: center; gap: 0.625rem; font-size: 1.125rem; font-weight: 500; color: var(--accent); }
  .back svg { width: 1.25rem; height: 1.25rem; transition: transform 320ms var(--ease-out); }
  .back:hover svg { transform: translateX(-0.3rem); }
  footer { margin-top: auto; padding-top: 1.25rem; border-top: 1px solid var(--rule); font-size: 0.9375rem; color: var(--muted); }
  footer p { margin: 0; max-width: 62ch; }
  footer a { color: var(--ink); }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition-duration: 0s !important; }
  }
`;
