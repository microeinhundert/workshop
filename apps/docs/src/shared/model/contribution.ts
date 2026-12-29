import type { MacroAsyncDocsCollection } from 'fumadocs-mdx/runtime/macro';
import type { MDXComponents } from 'mdx/types';
import type { ComponentType } from 'react';

/**
 * What a project says about its docs, as plain data a configuration file can read: the name its
 * sub-site shows in the navigation bar and page titles, the sentence the landing page of the documented
 * projects lists it by, and the name of the public npm package the docs document, left out by a project
 * that publishes none. It names no repository: the shell links the one the root manifest names.
 */
export interface DocsProfile {
  readonly description: string;
  readonly package?: string;
  readonly title: string;
}

/**
 * A page of the docs the landing page links: where it leads (a path below the
 * sub-site's base, starting with the docs route) and what a reader finds there.
 */
export interface DocsLink {
  readonly description: string;
  readonly title: string;
  readonly to: string;
}

/**
 * A button of the landing page: its label and where it leads (a path below the sub-site's base).
 */
interface DocsAction {
  readonly label: string;
  readonly to: string;
}

/**
 * One of the ways through the docs: the anchor of its heading, what it gives the
 * reader and its pages, in reading order. The landing page draws its pages as
 * numbered stops on a rail, and sets the first path apart as the one to start with.
 */
export interface ReadingPath {
  readonly anchor: string;
  readonly lead: string;
  readonly pages: readonly DocsLink[];
  readonly title: string;
}

/**
 * The command a reader starts with, which the landing page offers to copy under its title ("Install"), with the page
 * that explains what has to come first (a registry, a token) and the label of the link to it.
 */
export interface DocsInstall {
  readonly command: string;
  readonly guide: DocsAction;
  readonly title: string;
}

/**
 * What a band of the landing page says beside its content: its heading and one sentence.
 */
export interface DocsBand {
  readonly lead: string;
  readonly title: string;
}

/**
 * One reason to use the project, as the landing page lists it: a short claim and the sentence that backs it.
 */
export interface DocsHighlight {
  readonly description: string;
  readonly title: string;
}

/**
 * What a project's landing page shows, a sentence of it quoting code between backticks: the graphic of its opening, the
 * headline under its name, the pitch (also its description), the command a reader starts with, the label and target of
 * its main button, the reasons to use it, a demo, the ways through the docs and the other main paths.
 */
interface DocsLanding {
  readonly backdrop: ComponentType;
  /**
   * Where the backdrop sits: beside the words on a wide screen and above them on a
   * narrow one, or behind them across the whole screen, as a picture does, which sets
   * the opening in the dark theme whatever the reader's. Beside them when omitted.
   */
  readonly backdropPlacement?: 'behind' | 'beside';
  readonly demo: ComponentType;
  /**
   * What the demo's band says it shows.
   */
  readonly demoBand: DocsBand;
  readonly headline: string;
  readonly highlights: readonly DocsHighlight[];
  /**
   * What the band of the highlights says they are.
   */
  readonly highlightsBand: DocsBand;
  readonly install: DocsInstall;
  readonly moreLinks: readonly DocsLink[];
  readonly paths: readonly ReadingPath[];
  readonly pitch: string;
  readonly primaryAction: DocsAction;
}

/**
 * Props of a project's logo mark: the classes that size and place it; it draws in the text colour.
 */
export interface DocsMarkProps {
  readonly className?: string;
}

/**
 * A project's logo: the mark the navigation bar shows beside its name, and the same
 * mark as SVG for the favicon, in one colour that reads on a light and a dark tab bar.
 */
interface DocsBrand {
  readonly faviconSvg: string;
  readonly mark: ComponentType<DocsMarkProps>;
}

/**
 * The picture a link preview of any page of a project shows, as SVG at the size of the card
 * (`SOCIAL_CARD_WIDTH` by `SOCIAL_CARD_HEIGHT`), and what it shows for a reader who cannot see it.
 */
interface DocsSocialCard {
  readonly alt: string;
  readonly svg: string;
}

/**
 * What a project contributes to the docs, on top of its profile. Its folder holds the rest
 * of its docs (the examples, the generators that write generated pages before the build,
 * the checks that compare pages with the project's code), which the shell never reads.
 */
export interface DocsContribution extends DocsProfile {
  /**
   * The project's logo.
   */
  readonly brand: DocsBrand;
  /**
   * The pages the project compiles, as `defineDocs` of fumadocs-mdx compiles them
   * with their content loaded lazily, which its own module declares with a literal
   * `dir: 'content/docs'`, since fumadocs-mdx reads the folder from the source text.
   */
  readonly docs: MacroAsyncDocsCollection;
  /**
   * The project's landing page.
   */
  readonly landing: DocsLanding;
  /**
   * The components the project's pages use without importing them.
   */
  readonly mdxComponents: MDXComponents;
  /**
   * The project's social card.
   */
  readonly socialCard: DocsSocialCard;
}
