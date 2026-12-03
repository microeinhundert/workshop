import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { INDEX_STYLE } from '#src/app/cli/root-index-style.ts';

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
      return unindent`
        @font-face {
          font-family: "Schibsted Grotesk";
          font-style: normal;
          font-weight: 400 700;
          font-display: swap;
          src: url("${basePath}${FONTS_FOLDER}/${file}") format("woff2");
          unicode-range: ${range};
        }
      `;
    }),
    '\n\n',
  );
};

/**
 * The look of the pages the assembler writes, an editorial index: one typeface, ink on warm paper, hairline rules
 * between the entries and one accent for what a reader can follow. Every text colour keeps at least 4.5:1 against the
 * paper (WCAG AA) in the light and the dark scheme; the pages follow the reader's system.
 */
export const STYLE = unindent`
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

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  html {
    background: var(--paper);
    -webkit-text-size-adjust: 100%;
  }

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

  ::selection {
    background: var(--accent);
    color: var(--paper);
  }

  a {
    color: inherit;
    text-decoration-thickness: 1px;
    text-underline-offset: 0.22em;
  }

  a:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
    border-radius: 4px;
  }

  .frame {
    display: flex;
    flex-direction: column;
    gap: clamp(3.5rem, 9vw, 6.5rem);
    min-height: 100vh;
    max-width: 68rem;
    margin: 0 auto;
    padding: clamp(3.5rem, 10vw, 8rem) clamp(1.25rem, 5vw, 3rem) 2.5rem;
  }

  main {
    display: flex;
    flex-direction: column;
    gap: clamp(3.5rem, 9vw, 6.5rem);
  }

  h1 {
    margin: 0;
    font-size: clamp(2.25rem, 11vw, 6rem);
    font-weight: 600;
    line-height: 0.95;
    letter-spacing: -0.035em;
    text-wrap: balance;
  }

  .lead {
    max-width: 34ch;
    margin: 1.5rem 0 0;
    font-size: clamp(1.1875rem, 2.4vw, 1.4375rem);
    line-height: 1.4;
    color: var(--muted);
    text-wrap: pretty;
  }

  ${INDEX_STYLE}

  .back-line {
    margin: 2.5rem 0 0;
  }

  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    font-size: 1.125rem;
    font-weight: 500;
    color: var(--accent);
  }

  .back svg {
    width: 1.25rem;
    height: 1.25rem;
    transition: transform 320ms var(--ease-out);
  }

  .back:hover svg {
    transform: translateX(-0.3rem);
  }

  footer {
    margin-top: auto;
    padding-top: 1.25rem;
    border-top: 1px solid var(--rule);
    font-size: 0.9375rem;
    color: var(--muted);
  }

  footer p {
    margin: 0;
    max-width: 62ch;
  }

  footer a {
    color: var(--ink);
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      transition-duration: 0s !important;
    }
  }
`;
