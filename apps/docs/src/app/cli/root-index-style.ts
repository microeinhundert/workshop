import { unindent } from '@microeinhundert/effect-kit';

/**
 * The look of the root page's index of projects: its heading and count, and each project's entry between hairline rules,
 * whose title turns the accent and whose arrow moves on hover and keyboard focus. Part of the root pages' stylesheet
 * (`STYLE`, `root-style.ts`), whose colours and easing it uses.
 */
export const INDEX_STYLE = unindent`
  .index-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: 0.875rem;
    border-bottom: 1.5px solid var(--strong-rule);
  }

  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    letter-spacing: -0.005em;
  }

  .count {
    font-size: 0.9375rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .index {
    margin: 0;
    padding: 0;
    list-style: none;
  }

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

  .project:has(.entry:hover)::after,
  .project:has(.entry:focus-visible)::after {
    transform: scaleX(1);
  }

  .entry {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.75rem 2rem;
    text-decoration: none;
  }

  .entry:focus-visible {
    outline-offset: 8px;
  }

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

  .entry:hover h3,
  .entry:focus-visible h3 {
    color: var(--accent);
  }

  .entry p {
    grid-column: 1 / -1;
    max-width: 58ch;
    margin: 0;
    line-height: 1.6;
    color: var(--muted);
    text-wrap: pretty;
  }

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

  .entry:hover .arrow,
  .entry:focus-visible .arrow {
    transform: translateX(0.375rem);
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin: 0;
    font-family: var(--mono);
    font-size: 0.8125rem;
    color: var(--muted);
  }

  .meta span,
  .meta a {
    display: inline-flex;
    align-items: center;
    min-height: 1.5rem;
  }

  .meta a {
    color: var(--accent);
  }

  @media (min-width: 48rem) {
    .project,
    .entry {
      grid-template-columns: minmax(11rem, 17rem) minmax(0, 1fr) auto;
      column-gap: 3rem;
    }

    .entry {
      grid-column: 1 / -1;
      grid-template-columns: subgrid;
    }

    .entry p {
      grid-column: 2;
      grid-row: 1;
    }

    .entry .arrow {
      grid-column: 3;
    }

    .meta {
      grid-column: 2;
    }
  }
`;
