import type { MacroAsyncDocsCollection } from 'fumadocs-mdx/runtime/macro';
import type { MDXComponents } from 'mdx/types';
import type { ComponentType } from 'react';

/**
 * What a project says about its docs, as plain data a configuration file can read: the name its sub-site shows in the
 * navigation bar and page titles, the sentence the landing page of the documented projects lists it by, and the
 * repository its navigation bar links.
 */
export interface DocsProfile {
  readonly description: string;
  readonly repositoryUrl: string;
  readonly title: string;
}

/**
 * A page of the docs the landing page links: where it leads (a path below the sub-site's base, starting with the docs
 * route) and what a reader finds there.
 */
export interface DocsLink {
  readonly description: string;
  readonly title: string;
  readonly to: string;
}

/**
 * A button of the landing page: its label and where it leads (a path below the sub-site's base).
 */
export interface DocsAction {
  readonly label: string;
  readonly to: string;
}

/**
 * One of the ways through the docs: the anchor of its heading, what it gives the reader and its pages, in reading
 * order.
 */
export interface ReadingPath {
  readonly anchor: string;
  readonly lead: string;
  readonly pages: readonly DocsLink[];
  readonly title: string;
}

/**
 * What a project's landing page shows below its name: the pitch (also its description), the label and target of its main
 * button, a demo, the ways through the docs and the other main paths.
 */
export interface DocsLanding {
  readonly demo: ComponentType;
  readonly moreLinks: readonly DocsLink[];
  readonly paths: readonly ReadingPath[];
  readonly pitch: string;
  readonly primaryAction: DocsAction;
}

/**
 * The picture a link preview of any page of a project shows, as SVG at the size of the card
 * (`SOCIAL_CARD_WIDTH` by `SOCIAL_CARD_HEIGHT`), and what it shows for a reader who cannot see it.
 */
export interface DocsSocialCard {
  readonly alt: string;
  readonly svg: string;
}

/**
 * What a project contributes to the docs: the pages it compiles (`docs`, as `defineDocs` of fumadocs-mdx compiles them with their
 * content loaded lazily, which its own module declares with a literal
 * `dir: 'content/docs'`, since fumadocs-mdx reads the folder from the source text), the components its pages use
 * without importing them, its landing page and its social card, on top of its profile. Its folder holds the rest of
 * its docs (the examples, the generators that write generated pages before the build, the checks that compare pages
 * with the project's code), which the shell never reads.
 */
export interface DocsContribution extends DocsProfile {
  readonly docs: MacroAsyncDocsCollection;
  readonly landing: DocsLanding;
  readonly mdxComponents: MDXComponents;
  readonly socialCard: DocsSocialCard;
}
